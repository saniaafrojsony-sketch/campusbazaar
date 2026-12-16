// FEATURE 4: Pickup verification and order management
// Mounted at /api/pickup  (see features/index.js)
//
// Works for BOTH kinds of seller orders:
//   FOOD  = a normal pre-order (FoodOrder table, made by server.js)
//   GROUP = a bulk order       (GroupOrder table, Feature 2)
//
// What it gives the seller:
//   - a time-sorted list of TODAY's orders
//   - "enter the 6-digit code" -> order becomes COMPLETED
//   - "No-Show" after the pickup window -> stock is NOT returned
// And for buyers:
//   - the "consume within" safety notice on food

const express = require("express");
const prisma = require("../../db");
const {
  HttpError,
  sendError,
  requireLogin,
  requireSeller,
  readBody,
  toId,
  getSettings,
} = require("../shared/helpers");
const {
  DEFAULT_TZ_OFFSET_MINUTES,
  dayRange,
  consumeNotice,
  consumeByTime,
} = require("./pickupLogic");

const router = express.Router();

// ---------- Shaping orders for the seller's list ----------

// FoodOrder and GroupOrder use different status words. The list uses one:
//   WAITING (not collected yet), COMPLETED, NO_SHOW
function simpleStatus(rawStatus) {
  if (rawStatus === "PLACED" || rawStatus === "CONFIRMED") return "WAITING";
  return rawStatus; // COMPLETED or NO_SHOW
}

function listRow(type, order, now) {
  const status = simpleStatus(order.status);

  return {
    orderType: type, // "FOOD" or "GROUP"
    id: order.id,
    ref: `${type}-${order.id}`,
    itemName: order.itemName,
    quantity: order.quantity,
    totalAmount: order.totalAmount,
    // Who is collecting: the student, or the group's name.
    customerName: type === "FOOD" ? order.student.name : order.groupName,
    memberCount: type === "GROUP" ? order.members.length : undefined,
    pickupPoint: type === "FOOD" ? order.foodListing.pickupPoint : order.pickupPoint,
    pickupStart: order.pickupStart,
    pickupEnd: order.pickupEnd,
    status,
    isWaiting: status === "WAITING",
    // The seller may mark a No-Show only once the pickup window is over.
    canMarkNoShow: status === "WAITING" && new Date(order.pickupEnd) <= now,
    completedAt: order.completedAt,
    noShowAt: order.noShowAt,
    consumeNotice: consumeNotice(
      type === "FOOD" ? order.foodListing.consumeWithinHours : order.consumeWithinHours
    ),
    // NOTE: the handover code is NOT sent to the seller on purpose.
  };
}

// ---------- Today's orders ----------

// GET /api/pickup/today
// Optional:  ?date=2026-12-16       a different day
//            ?status=WAITING        or COMPLETED / NO_SHOW
//            ?tzOffsetMinutes=360   the browser's time zone (minutes ahead of UTC)
router.get("/today", requireSeller, async (req, res) => {
  try {
    const sellerId = req.session.user.id;
    const now = new Date();

    const offset =
      req.query.tzOffsetMinutes === undefined
        ? DEFAULT_TZ_OFFSET_MINUTES
        : Number(req.query.tzOffsetMinutes);
    if (!Number.isFinite(offset) || offset < -840 || offset > 840) {
      return res.status(400).json({ error: "tzOffsetMinutes must be between -840 and 840." });
    }

    const day = dayRange(req.query.date, offset, now);
    if (!day) {
      return res.status(400).json({ error: "Date must look like 2026-12-16." });
    }

    const statusFilter = String(req.query.status || "").toUpperCase();

    const [foodOrders, groupOrders] = await Promise.all([
      prisma.foodOrder.findMany({
        where: {
          sellerId,
          pickupStart: { gte: day.start, lt: day.end },
          status: { not: "CANCELLED" },
        },
        include: {
          student: { select: { id: true, name: true } },
          foodListing: { select: { pickupPoint: true, consumeWithinHours: true } },
        },
      }),
      prisma.groupOrder.findMany({
        where: {
          sellerId,
          pickupStart: { gte: day.start, lt: day.end },
          status: { in: ["CONFIRMED", "COMPLETED", "NO_SHOW"] },
        },
        include: { members: true },
      }),
    ]);

    let rows = [
      ...foodOrders.map((order) => listRow("FOOD", order, now)),
      ...groupOrders.map((order) => listRow("GROUP", order, now)),
    ];

    // Earliest pickup first. Same time -> older order first.
    rows.sort((a, b) => {
      const byTime = new Date(a.pickupStart) - new Date(b.pickupStart);
      return byTime !== 0 ? byTime : a.id - b.id;
    });

    const counts = {
      total: rows.length,
      waiting: rows.filter((row) => row.status === "WAITING").length,
      completed: rows.filter((row) => row.status === "COMPLETED").length,
      noShow: rows.filter((row) => row.status === "NO_SHOW").length,
    };

    if (statusFilter) {
      rows = rows.filter((row) => row.status === statusFilter);
    }

    res.json({ date: day.label, counts, orders: rows });
  } catch (error) {
    sendError(res, error, "Could not load today's orders.");
  }
});

// ---------- Verify the 6-digit code ----------

// The student shows their code; the seller types it here.
// POST /api/pickup/verify
// Body: { "code": "123456" }
// Optional: "orderType": "FOOD" | "GROUP" and "orderId" to point at one order
//           (only needed if two orders ever share a code).
router.post("/verify", requireSeller, async (req, res) => {
  try {
    const body = readBody(req);
    const sellerId = req.session.user.id;

    const code = String(body.code || "").trim();
    const orderType = String(body.orderType || "").toUpperCase();
    const orderId = body.orderId === undefined ? null : toId(body.orderId);

    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: "Enter the 6-digit handover code." });
    }
    if (orderType && orderType !== "FOOD" && orderType !== "GROUP") {
      return res.status(400).json({ error: "orderType must be FOOD or GROUP." });
    }
    if (body.orderId !== undefined && !orderId) {
      return res.status(400).json({ error: "Invalid orderId." });
    }

    // Look only at THIS seller's orders that are still waiting.
    const matches = [];

    if (!orderType || orderType === "FOOD") {
      const where = { sellerId, handoverCode: code, status: "PLACED" };
      if (orderId) where.id = orderId;
      const food = await prisma.foodOrder.findFirst({ where });
      if (food) matches.push({ type: "FOOD", id: food.id });
    }

    if (!orderType || orderType === "GROUP") {
      const where = { sellerId, handoverCode: code, status: "CONFIRMED" };
      if (orderId) where.id = orderId;
      const group = await prisma.groupOrder.findFirst({ where });
      if (group) matches.push({ type: "GROUP", id: group.id });
    }

    if (matches.length === 0) {
      // Give a friendlier message if this code was already used.
      const [doneFood, doneGroup] = await Promise.all([
        prisma.foodOrder.findFirst({
          where: { sellerId, handoverCode: code, status: { not: "PLACED" } },
        }),
        prisma.groupOrder.findFirst({
          where: { sellerId, handoverCode: code, status: { not: "CONFIRMED" } },
        }),
      ]);
      if (doneFood || doneGroup) {
        return res.status(400).json({ error: "This order is already completed or closed." });
      }
      return res.status(400).json({ error: "That code does not match any waiting order of yours." });
    }

    if (matches.length > 1) {
      return res.status(400).json({
        error: "Two orders use this code. Send orderType (FOOD or GROUP) as well.",
      });
    }

    const match = matches[0];
    const table = match.type === "FOOD" ? prisma.foodOrder : prisma.groupOrder;
    const waitingStatus = match.type === "FOOD" ? "PLACED" : "CONFIRMED";

    // "Only if still waiting" stops a double click from completing it twice.
    const flipped = await table.updateMany({
      where: { id: match.id, sellerId, status: waitingStatus },
      data: { status: "COMPLETED", completedAt: new Date() },
    });
    if (flipped.count === 0) {
      return res.status(409).json({ error: "This order was just handled by someone else." });
    }

    res.json({ ok: true, orderType: match.type, id: match.id, ref: `${match.type}-${match.id}`, status: "COMPLETED" });
  } catch (error) {
    sendError(res, error, "Could not verify the order.");
  }
});

// ---------- No-Show ----------

// Records one missed pickup for a student and blocks them for a while once
// they reach the admin's limit. Same rules as the existing no-show route in
// server.js (limit and block days come from the admin settings).
async function penalizeStudent(tx, studentId, orderRef, sellerId, settings) {
  const student = await tx.user.findUnique({ where: { id: studentId } });

  const missedCount = (student.missedPickupCount || 0) + 1;
  const limit = settings.buyerNoShowLimit;
  const blockDays = settings.buyerBlockDays;

  const blockedUntil =
    missedCount >= limit
      ? new Date(Date.now() + blockDays * 24 * 60 * 60 * 1000)
      : student.blockedUntil;

  await tx.noShowLog.create({
    data: { studentId, orderRef, recordedBy: sellerId },
  });

  await tx.user.update({
    where: { id: studentId },
    data: { missedPickupCount: missedCount, blockedUntil },
  });

  return { student, missedCount, limit, blockedUntil };
}

// The seller marks an order as No-Show after the pickup window ended.
// The food stock is NOT given back.
// POST /api/pickup/no-show
// Body: { "orderType": "FOOD" | "GROUP", "orderId": 12 }
router.post("/no-show", requireSeller, async (req, res) => {
  try {
    const body = readBody(req);
    const sellerId = req.session.user.id;

    const orderType = String(body.orderType || "").toUpperCase();
    const orderId = toId(body.orderId);

    if ((orderType !== "FOOD" && orderType !== "GROUP") || !orderId) {
      return res.status(400).json({ error: "Send orderType (FOOD or GROUP) and orderId." });
    }

    const isFood = orderType === "FOOD";
    const order = isFood
      ? await prisma.foodOrder.findUnique({ where: { id: orderId } })
      : await prisma.groupOrder.findUnique({ where: { id: orderId } });

    if (!order || order.sellerId !== sellerId) {
      return res.status(404).json({ error: "Order not found." });
    }

    const waitingStatus = isFood ? "PLACED" : "CONFIRMED";
    if (order.status !== waitingStatus) {
      return res.status(400).json({ error: "This order is already completed or closed." });
    }
    if (new Date(order.pickupEnd) > new Date()) {
      return res.status(400).json({
        error: "You can only mark a no-show after the pickup window ends.",
      });
    }

    // Who gets the missed pickup: the student, or the group's organizer.
    const responsibleId = isFood ? order.studentId : order.organizerId;
    const orderRef = isFood ? `ORDER-${order.id}` : `GROUP-${order.id}`;
    const settings = await getSettings();

    const result = await prisma.$transaction(async (tx) => {
      const table = isFood ? tx.foodOrder : tx.groupOrder;

      // Only if still waiting. Note: NOTHING here adds stock back.
      const flipped = await table.updateMany({
        where: { id: order.id, status: waitingStatus },
        data: { status: "NO_SHOW", noShowAt: new Date() },
      });
      if (flipped.count === 0) {
        throw new HttpError(409, "This order was just handled by someone else.");
      }

      return penalizeStudent(tx, responsibleId, orderRef, sellerId, settings);
    });

    // Email the student (saved in the same NotificationLog table the
    // other features use).
    const reason =
      result.missedCount >= result.limit
        ? `Your account is blocked from ordering until ${new Date(result.blockedUntil).toLocaleString()} after ${result.missedCount} missed pickups.`
        : `You have missed ${result.missedCount} pickup(s).`;

    await prisma.notificationLog.create({
      data: {
        userId: result.student.id,
        emailTo: result.student.email,
        subject: "CampusBazaar: pickup missed",
        body: `Hello ${result.student.name},\n\nOrder ${orderRef} was not collected during the pickup window.\n\n${reason}`,
      },
    });

    res.json({ ok: true, orderType, id: order.id, ref: `${orderType}-${order.id}`, status: "NO_SHOW" });
  } catch (error) {
    sendError(res, error, "Could not record the no-show.");
  }
});

// ---------- "Consume within" notice ----------

// The notice for one food listing, so the buyer sees it before ordering.
// GET /api/pickup/foods/7/notice
router.get("/foods/:id/notice", async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid food id." });
    }

    const listing = await prisma.foodListing.findUnique({ where: { id } });
    if (!listing) {
      return res.status(404).json({ error: "Food listing not found." });
    }

    res.json({
      foodListingId: listing.id,
      name: listing.name,
      consumeWithinHours: listing.consumeWithinHours,
      notice: consumeNotice(listing.consumeWithinHours),
    });
  } catch (error) {
    sendError(res, error, "Could not load the notice.");
  }
});

// The student's own food orders with the notice added.
// Once collected, it also says the latest safe time to eat.
// GET /api/pickup/my-food-orders
router.get("/my-food-orders", requireLogin, async (req, res) => {
  try {
    const orders = await prisma.foodOrder.findMany({
      where: { studentId: req.session.user.id },
      orderBy: { placedAt: "desc" },
      include: {
        seller: { select: { id: true, name: true } },
        foodListing: { select: { photoUrl: true, pickupPoint: true, consumeWithinHours: true } },
      },
    });

    res.json({
      orders: orders.map((order) => {
        const hours = order.foodListing.consumeWithinHours;
        return {
          id: order.id,
          itemName: order.itemName,
          quantity: order.quantity,
          totalAmount: order.totalAmount,
          status: order.status,
          handoverCode: order.handoverCode,
          pickupStart: order.pickupStart,
          pickupEnd: order.pickupEnd,
          pickupPoint: order.foodListing.pickupPoint,
          seller: order.seller,
          consumeWithinHours: hours,
          consumeNotice: consumeNotice(hours),
          consumeBy: consumeByTime(hours, order.completedAt),
        };
      }),
    });
  } catch (error) {
    sendError(res, error, "Could not load your orders.");
  }
});

module.exports = router;
