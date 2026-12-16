// FEATURE 2: Group and bulk orders
// Mounted at /api/group-orders  (see features/index.js)
//
// The story:
//   1. A student (the "organizer") asks ONE seller for a bulk order of at
//      least the admin's minimum meals (default 20) for a hall, club or study
//      group. The discount tier is worked out and saved with the order.
//   2. The seller ACCEPTS (if they have the capacity) or DECLINES.
//   3. On accept, the food stock is reserved and ONE 6-digit handover code is
//      created. Every member of the group can see the order and that code.
//   4. At pickup the seller verifies the code. That part is in
//      features/pickup-orders (Feature 4), shared with normal orders.

const express = require("express");
const prisma = require("../../db");
const {
  HttpError,
  sendError,
  requireLogin,
  requireSeller,
  requireAdmin,
  readBody,
  toId,
  getSettings,
  sendNotice,
  sendNoticeToMany,
  foodListingStatus,
  makeUniqueCode,
  blockedMessage,
} = require("../shared/helpers");
const {
  DEFAULT_MIN_MEALS,
  DEFAULT_TIERS,
  calculateBulkTotal,
  readBulkSettingsInput,
} = require("./discount");

const router = express.Router();

const GROUP_TYPES = ["HALL", "CLUB", "STUDY_GROUP"];
const MAX_MEMBERS = 100;

// ---------- Helpers ----------

// The admin's bulk rules. Falls back to the defaults until the admin saves.
async function loadBulkSettings() {
  const [row, tierRows] = await Promise.all([
    prisma.bulkOrderSetting.findUnique({ where: { id: 1 } }),
    prisma.bulkDiscountTier.findMany({ orderBy: { minQuantity: "asc" } }),
  ]);

  if (!row) {
    return { minMeals: DEFAULT_MIN_MEALS, tiers: DEFAULT_TIERS };
  }

  return {
    minMeals: row.minMeals,
    tiers: tierRows.map((tier) => ({
      minQuantity: tier.minQuantity,
      discountPercent: tier.discountPercent,
    })),
  };
}

// "a@x.com, b@x.com" or ["a@x.com"] -> clean list of lower-case emails.
function readEmails(value) {
  const raw = Array.isArray(value) ? value : String(value || "").split(/[,\s;]+/);
  const emails = raw
    .map((item) => String(item).trim().toLowerCase())
    .filter((item) => item.includes("@"));
  return [...new Set(emails)];
}

// Looks up registered users for a list of emails.
// Returns { users, notFound }.
async function findUsersByEmail(emails) {
  if (emails.length === 0) return { users: [], notFound: [] };

  const users = await prisma.user.findMany({
    where: { email: { in: emails } },
    select: { id: true, name: true, email: true },
  });
  const foundEmails = new Set(users.map((user) => user.email));
  const notFound = emails.filter((email) => !foundEmails.has(email));
  return { users, notFound };
}

// Loads the names we need (organizer, seller, members) in ONE query,
// then builds the JSON for each order.
// viewerId decides who may see the handover code (members only).
async function shapeOrders(orders, viewerId) {
  const ids = new Set();
  for (const order of orders) {
    ids.add(order.organizerId);
    ids.add(order.sellerId);
    order.members.forEach((member) => ids.add(member.userId));
  }

  const users = await prisma.user.findMany({
    where: { id: { in: [...ids] } },
    select: { id: true, name: true },
  });
  const nameOf = new Map(users.map((user) => [user.id, user.name]));

  return orders.map((order) => {
    const viewerIsMember = order.members.some((member) => member.userId === viewerId);
    const codeIsReady = order.status === "CONFIRMED" || order.status === "COMPLETED";

    return {
      id: order.id,
      groupName: order.groupName,
      groupType: order.groupType,
      status: order.status,
      itemName: order.itemName,
      quantity: order.quantity,
      unitPrice: order.unitPrice,
      subtotal: order.subtotal,
      discountPercent: order.discountPercent,
      discountAmount: order.discountAmount,
      totalAmount: order.totalAmount,
      platformFee: order.platformFee,
      pickupPoint: order.pickupPoint,
      pickupStart: order.pickupStart,
      pickupEnd: order.pickupEnd,
      note: order.note,
      declineReason: order.declineReason,
      createdAt: order.createdAt,
      respondedAt: order.respondedAt,
      completedAt: order.completedAt,
      organizer: { id: order.organizerId, name: nameOf.get(order.organizerId) },
      seller: { id: order.sellerId, name: nameOf.get(order.sellerId) },
      members: order.members.map((member) => ({
        id: member.userId,
        name: nameOf.get(member.userId),
      })),
      // The seller must NOT see the code (they type in what the student shows).
      // Only group members see it, and only once the seller has accepted.
      handoverCode: viewerIsMember && codeIsReady ? order.handoverCode : null,
    };
  });
}

// Reads one order or sends 404. Only the organizer-side checks are done by
// the callers.
async function loadOrder(idText) {
  const id = toId(idText);
  if (!id) throw new HttpError(400, "Invalid order id.");

  const order = await prisma.groupOrder.findUnique({
    where: { id },
    include: { members: true },
  });
  if (!order) throw new HttpError(404, "Group order not found.");
  return order;
}

// ---------- Admin settings (minimum meals + discount tiers) ----------

// Anyone can read the rules, so the order form can show them.
// GET /api/group-orders/settings
router.get("/settings", async (_req, res) => {
  try {
    res.json({ settings: await loadBulkSettings() });
  } catch (error) {
    sendError(res, error, "Could not load the bulk order rules.");
  }
});

// Admin saves the rules. Existing orders keep the discount they were placed
// with, so a change only affects NEW orders.
// PUT /api/group-orders/admin/settings
// Body: { "minMeals": 20, "tiers": [ { "minQuantity": 20, "discountPercent": 5 } ] }
router.put("/admin/settings", requireAdmin, async (req, res) => {
  try {
    const input = readBulkSettingsInput(readBody(req));
    if (input.error) {
      return res.status(400).json({ error: input.error });
    }

    await prisma.$transaction([
      prisma.bulkOrderSetting.upsert({
        where: { id: 1 },
        update: { minMeals: input.data.minMeals },
        create: { id: 1, minMeals: input.data.minMeals },
      }),
      prisma.bulkDiscountTier.deleteMany({}),
      prisma.bulkDiscountTier.createMany({ data: input.data.tiers }),
    ]);

    res.json({ settings: await loadBulkSettings() });
  } catch (error) {
    sendError(res, error, "Could not save the bulk order rules.");
  }
});

// ---------- Price preview ----------

// Shows what a bulk order would cost, before the student sends it.
// GET /api/group-orders/preview?foodListingId=3&quantity=25
router.get("/preview", async (req, res) => {
  try {
    const foodListingId = toId(req.query.foodListingId);
    const quantity = Number(req.query.quantity);

    if (!foodListingId || !Number.isInteger(quantity) || quantity < 1) {
      return res.status(400).json({ error: "Give a foodListingId and a whole quantity." });
    }

    const listing = await prisma.foodListing.findUnique({ where: { id: foodListingId } });
    if (!listing) {
      return res.status(404).json({ error: "That food listing does not exist." });
    }

    const [rules, settings] = await Promise.all([loadBulkSettings(), getSettings()]);
    const money = calculateBulkTotal(listing.price, quantity, rules.tiers, settings.platformFeePercent);

    res.json({
      itemName: listing.name,
      unitPrice: listing.price,
      quantity,
      minMeals: rules.minMeals,
      meetsMinimum: quantity >= rules.minMeals,
      portionsLeft: listing.quantityLeft,
      ...money,
    });
  } catch (error) {
    sendError(res, error, "Could not work out the price.");
  }
});

// ---------- Student side ----------

// Place a bulk order request.
// POST /api/group-orders
// Body: { foodListingId, quantity, groupName, groupType, memberEmails, note }
router.post("/", requireLogin, async (req, res) => {
  try {
    const body = readBody(req);
    const user = req.session.user;

    const foodListingId = toId(body.foodListingId);
    const quantity = Number(body.quantity);
    const groupName = String(body.groupName || "").trim();
    const groupType = String(body.groupType || "STUDY_GROUP").toUpperCase();
    const note = String(body.note || "").trim();

    if (!foodListingId) {
      return res.status(400).json({ error: "Choose a food listing." });
    }
    if (groupName.length < 2 || groupName.length > 60) {
      return res.status(400).json({ error: "Group name must be 2 to 60 characters." });
    }
    if (!GROUP_TYPES.includes(groupType)) {
      return res.status(400).json({ error: "Group type must be HALL, CLUB or STUDY_GROUP." });
    }
    if (note.length > 300) {
      return res.status(400).json({ error: "Note can be at most 300 characters." });
    }

    const rules = await loadBulkSettings();
    if (!Number.isInteger(quantity) || quantity < rules.minMeals) {
      return res.status(400).json({
        error: `A bulk order needs at least ${rules.minMeals} meals.`,
      });
    }

    const listing = await prisma.foodListing.findUnique({ where: { id: foodListingId } });
    if (!listing) {
      return res.status(404).json({ error: "That food listing no longer exists." });
    }
    if (listing.sellerId === user.id) {
      return res.status(400).json({ error: "You cannot order your own food." });
    }
    if (foodListingStatus(listing) !== "OPEN") {
      return res.status(400).json({ error: "This listing is closed or sold out." });
    }
    if (quantity > listing.quantityLeft) {
      return res.status(409).json({
        error: `The seller only has ${listing.quantityLeft} portions left.`,
      });
    }

    const blocked = await blockedMessage(user.id);
    if (blocked) {
      return res.status(403).json({ error: blocked });
    }

    // Members: the organizer plus everyone whose email was listed.
    const emails = readEmails(body.memberEmails);
    const { users: found, notFound } = await findUsersByEmail(emails);

    const memberIds = new Set([user.id]);
    found.forEach((member) => {
      if (member.id !== listing.sellerId) memberIds.add(member.id);
    });
    if (memberIds.size > MAX_MEMBERS) {
      return res.status(400).json({ error: `A group can have at most ${MAX_MEMBERS} members.` });
    }

    // The discount is worked out NOW and saved, so later admin changes
    // never alter this order.
    const settings = await getSettings();
    const money = calculateBulkTotal(
      listing.price,
      quantity,
      rules.tiers,
      settings.platformFeePercent
    );

    const created = await prisma.groupOrder.create({
      data: {
        groupName,
        groupType,
        organizerId: user.id,
        sellerId: listing.sellerId,
        foodListingId: listing.id,
        itemName: listing.name,
        quantity,
        unitPrice: listing.price,
        ...money,
        pickupPoint: listing.pickupPoint,
        consumeWithinHours: listing.consumeWithinHours,
        pickupStart: listing.pickupStart,
        pickupEnd: listing.pickupEnd,
        note: note || null,
        status: "PENDING",
        members: { create: [...memberIds].map((userId) => ({ userId })) },
      },
      include: { members: true },
    });

    await sendNotice(
      listing.sellerId,
      "CampusBazaar: new bulk order request",
      `${groupName} asked for ${quantity} x ${listing.name} (total ${money.totalAmount} BDT after ${money.discountPercent}% discount). ` +
        "Please accept or decline it in your dashboard."
    );

    const [order] = await shapeOrders([created], user.id);
    res.status(201).json({ order, emailsNotFound: notFound });
  } catch (error) {
    sendError(res, error, "Could not place the bulk order.");
  }
});

// Every group order I belong to (as organizer or member).
// GET /api/group-orders/my
router.get("/my", requireLogin, async (req, res) => {
  try {
    const orders = await prisma.groupOrder.findMany({
      where: { members: { some: { userId: req.session.user.id } } },
      orderBy: { createdAt: "desc" },
      include: { members: true },
    });

    res.json({ orders: await shapeOrders(orders, req.session.user.id) });
  } catch (error) {
    sendError(res, error, "Could not load your group orders.");
  }
});

// ---------- Seller side ----------

// The seller's bulk requests. Optional filter: ?status=PENDING
// GET /api/group-orders/seller
router.get("/seller", requireSeller, async (req, res) => {
  try {
    const where = { sellerId: req.session.user.id };
    const status = String(req.query.status || "").toUpperCase();
    if (status) where.status = status;

    const orders = await prisma.groupOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: { members: true },
    });

    res.json({ orders: await shapeOrders(orders, req.session.user.id) });
  } catch (error) {
    sendError(res, error, "Could not load the bulk orders.");
  }
});

// Seller accepts. This reserves the stock and creates the handover code.
// PATCH /api/group-orders/:id/accept
router.patch("/:id/accept", requireSeller, async (req, res) => {
  try {
    const order = await loadOrder(req.params.id);

    if (order.sellerId !== req.session.user.id) {
      return res.status(404).json({ error: "Group order not found." });
    }
    if (order.status !== "PENDING") {
      return res.status(400).json({ error: "This request was already answered." });
    }
    if (new Date(order.pickupEnd) <= new Date()) {
      return res.status(400).json({ error: "The pickup window has already ended." });
    }

    let confirmed = null;

    // Retry only if the random code happens to be taken at the same moment.
    for (let attempt = 0; attempt < 5 && !confirmed; attempt++) {
      const code = await makeUniqueCode();

      try {
        confirmed = await prisma.$transaction(async (tx) => {
          // 1. Take the portions. This is the "capacity" check: it fails if
          //    the seller no longer has enough left.
          const taken = await tx.foodListing.updateMany({
            where: {
              id: order.foodListingId,
              status: "OPEN",
              quantityLeft: { gte: order.quantity },
            },
            data: { quantityLeft: { decrement: order.quantity } },
          });
          if (taken.count === 0) {
            throw new HttpError(
              409,
              "You do not have enough portions left for this order. You can decline it."
            );
          }

          // 2. Confirm, but only if it is still waiting (guards double clicks).
          const flipped = await tx.groupOrder.updateMany({
            where: { id: order.id, status: "PENDING" },
            data: { status: "CONFIRMED", handoverCode: code, respondedAt: new Date() },
          });
          if (flipped.count === 0) {
            throw new HttpError(400, "This request was already answered.");
          }

          return tx.groupOrder.findUnique({
            where: { id: order.id },
            include: { members: true },
          });
        });
      } catch (error) {
        if (error.code === "P2002") continue; // code clash, try another code
        throw error;
      }
    }

    if (!confirmed) {
      throw new HttpError(500, "Could not confirm the order. Please try again.");
    }

    await sendNoticeToMany(
      confirmed.members.map((member) => member.userId),
      "CampusBazaar: bulk order confirmed",
      `The bulk order for ${confirmed.groupName} (${confirmed.quantity} x ${confirmed.itemName}, ` +
        `total ${confirmed.totalAmount} BDT) was accepted.\n` +
        `Handover code for the whole group: ${confirmed.handoverCode}\n` +
        `Pickup: ${confirmed.pickupPoint}, ${new Date(confirmed.pickupStart).toLocaleString()} to ${new Date(confirmed.pickupEnd).toLocaleString()}.`
    );

    const [shaped] = await shapeOrders([confirmed], req.session.user.id);
    res.json({ order: shaped });
  } catch (error) {
    sendError(res, error, "Could not accept the order.");
  }
});

// Seller declines (for example, not enough capacity).
// PATCH /api/group-orders/:id/decline     Body: { "reason": "Too busy that day" }
router.patch("/:id/decline", requireSeller, async (req, res) => {
  try {
    const order = await loadOrder(req.params.id);

    if (order.sellerId !== req.session.user.id) {
      return res.status(404).json({ error: "Group order not found." });
    }

    const reason = String(readBody(req).reason || "").trim().slice(0, 200);

    const flipped = await prisma.groupOrder.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: { status: "DECLINED", declineReason: reason || null, respondedAt: new Date() },
    });
    if (flipped.count === 0) {
      return res.status(400).json({ error: "This request was already answered." });
    }

    await sendNoticeToMany(
      order.members.map((member) => member.userId),
      "CampusBazaar: bulk order declined",
      `The seller declined the bulk order for ${order.groupName}.` +
        (reason ? `\nReason: ${reason}` : "")
    );

    const updated = await prisma.groupOrder.findUnique({
      where: { id: order.id },
      include: { members: true },
    });
    const [shaped] = await shapeOrders([updated], req.session.user.id);
    res.json({ order: shaped });
  } catch (error) {
    sendError(res, error, "Could not decline the order.");
  }
});

// ---------- Organizer actions ----------

// Cancel. Allowed while PENDING, or after acceptance but BEFORE pickup starts
// (then the reserved portions go back on the shelf).
// PATCH /api/group-orders/:id/cancel
router.patch("/:id/cancel", requireLogin, async (req, res) => {
  try {
    const order = await loadOrder(req.params.id);

    if (order.organizerId !== req.session.user.id) {
      return res.status(404).json({ error: "Group order not found." });
    }

    if (order.status === "PENDING") {
      await prisma.groupOrder.updateMany({
        where: { id: order.id, status: "PENDING" },
        data: { status: "CANCELLED" },
      });
    } else if (order.status === "CONFIRMED") {
      if (new Date(order.pickupStart) <= new Date()) {
        return res.status(400).json({
          error: "The pickup window has started, so this order cannot be cancelled.",
        });
      }

      await prisma.$transaction(async (tx) => {
        const flipped = await tx.groupOrder.updateMany({
          where: { id: order.id, status: "CONFIRMED" },
          data: { status: "CANCELLED" },
        });
        if (flipped.count === 0) {
          throw new HttpError(400, "This order can no longer be cancelled.");
        }
        await tx.foodListing.update({
          where: { id: order.foodListingId },
          data: { quantityLeft: { increment: order.quantity } },
        });
      });
    } else {
      return res.status(400).json({ error: "This order can no longer be cancelled." });
    }

    await sendNotice(
      order.sellerId,
      "CampusBazaar: bulk order cancelled",
      `${order.groupName} cancelled its bulk order of ${order.quantity} x ${order.itemName}.`
    );

    res.json({ ok: true });
  } catch (error) {
    sendError(res, error, "Could not cancel the order.");
  }
});

// Add members by email.
// POST /api/group-orders/:id/members     Body: { "emails": ["a@x.com", "b@x.com"] }
router.post("/:id/members", requireLogin, async (req, res) => {
  try {
    const order = await loadOrder(req.params.id);

    if (order.organizerId !== req.session.user.id) {
      return res.status(404).json({ error: "Group order not found." });
    }
    if (order.status !== "PENDING" && order.status !== "CONFIRMED") {
      return res.status(400).json({ error: "Members can only be added to a live order." });
    }

    const emails = readEmails(readBody(req).emails);
    if (emails.length === 0) {
      return res.status(400).json({ error: "Give at least one email address." });
    }

    const { users, notFound } = await findUsersByEmail(emails);
    const fresh = users.filter(
      (user) =>
        user.id !== order.sellerId &&
        !order.members.some((member) => member.userId === user.id)
    );

    if (order.members.length + fresh.length > MAX_MEMBERS) {
      return res.status(400).json({ error: `A group can have at most ${MAX_MEMBERS} members.` });
    }

    await prisma.groupOrderMember.createMany({
      data: fresh.map((user) => ({ groupOrderId: order.id, userId: user.id })),
      skipDuplicates: true,
    });

    // A person who joins a confirmed order should get the code too.
    if (order.status === "CONFIRMED" && fresh.length > 0) {
      await sendNoticeToMany(
        fresh.map((user) => user.id),
        "CampusBazaar: you were added to a bulk order",
        `You are part of the bulk order for ${order.groupName}. Handover code: ${order.handoverCode}`
      );
    }

    const updated = await prisma.groupOrder.findUnique({
      where: { id: order.id },
      include: { members: true },
    });
    const [shaped] = await shapeOrders([updated], req.session.user.id);
    res.json({ order: shaped, emailsNotFound: notFound });
  } catch (error) {
    sendError(res, error, "Could not add the members.");
  }
});

// Remove a member (the organizer cannot be removed).
// DELETE /api/group-orders/:id/members/:userId
router.delete("/:id/members/:userId", requireLogin, async (req, res) => {
  try {
    const order = await loadOrder(req.params.id);
    const userId = toId(req.params.userId);

    if (order.organizerId !== req.session.user.id) {
      return res.status(404).json({ error: "Group order not found." });
    }
    if (!userId || userId === order.organizerId) {
      return res.status(400).json({ error: "The organizer cannot be removed." });
    }

    await prisma.groupOrderMember.deleteMany({
      where: { groupOrderId: order.id, userId },
    });

    res.json({ ok: true });
  } catch (error) {
    sendError(res, error, "Could not remove the member.");
  }
});

// ---------- One order ----------

// Members, the seller and the admin can open one order.
// GET /api/group-orders/:id     (keep LAST so it does not swallow other paths)
router.get("/:id", requireLogin, async (req, res) => {
  try {
    const order = await loadOrder(req.params.id);
    const user = req.session.user;

    const isMember = order.members.some((member) => member.userId === user.id);
    const isSeller = order.sellerId === user.id;
    const isAdmin = user.role === "ADMIN";

    if (!isMember && !isSeller && !isAdmin) {
      return res.status(404).json({ error: "Group order not found." });
    }

    const [shaped] = await shapeOrders([order], user.id);
    res.json({ order: shaped });
  } catch (error) {
    sendError(res, error, "Could not load the group order.");
  }
});

module.exports = router;
