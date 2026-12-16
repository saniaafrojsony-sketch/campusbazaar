// FEATURE 3: Stall menu and pre-order
// Mounted at /api/stall-preorders  (see features/index.js)
//
// The story:
//   - The club representative of an approved (ACTIVE) stall manages the
//     stall's menu: item name, price and available quantity.
//   - Students reserve items online before the fair. The quantity drops
//     instantly and the student gets a 6-digit pickup code.
//   - At the stall, the representative types the code to verify it and hand
//     over the items.
//
// "Stall" = a row of the FairStall table made by the live-sales feature
// (POST /api/fairs/stalls). The representative is the stall's repId.

const express = require("express");
const prisma = require("../../db");
const {
  HttpError,
  sendError,
  requireLogin,
  readBody,
  toId,
  roundMoney,
  sendNotice,
  makeUniqueCode,
  blockedMessage,
} = require("../shared/helpers");

const router = express.Router();

// When a pre-order is collected, also add it to the stall's sales so the
// live leaderboard (routes/stall-leaderboard.js) counts the money.
// Set to false if your team wants reps to type every sale by hand instead.
const RECORD_SALE_ON_COLLECT = true;

const MAX_LINES_PER_PREORDER = 10; // different items in one reservation
const MAX_PER_ITEM = 20; // how many of one item a student may reserve

// ---------- Helpers ----------

// Loads a stall and checks that this user runs it (or is the admin).
async function loadManagedStall(user, stallIdValue) {
  const stallId = toId(stallIdValue);
  if (!stallId) throw new HttpError(400, "Invalid stall id.");

  const stall = await prisma.fairStall.findUnique({ where: { id: stallId } });
  if (!stall) throw new HttpError(404, "Stall not found.");

  if (user.role !== "ADMIN" && stall.repId !== user.id) {
    throw new HttpError(403, "Only this stall's club representative can do this.");
  }
  return stall;
}

// Only approved (ACTIVE) stalls may change their menu or take pre-orders.
function mustBeActive(stall) {
  if (stall.status !== "ACTIVE") {
    throw new HttpError(400, "This stall is not active.");
  }
}

// Checks the item form. Returns { data } or { error }.
// When partial is true (editing), only the fields that were sent are checked.
function readItemInput(body, partial) {
  const data = {};

  if (!partial || body.name !== undefined) {
    const name = String(body.name || "").trim();
    if (name.length < 2 || name.length > 60) {
      return { error: "Item name must be 2 to 60 characters." };
    }
    data.name = name;
  }

  if (!partial || body.price !== undefined) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price <= 0 || price > 100000) {
      return { error: "Price must be more than 0 and at most 100000 BDT." };
    }
    data.price = roundMoney(price);
  }

  if (!partial || body.quantityAvailable !== undefined) {
    const quantity = Number(body.quantityAvailable);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 10000) {
      return { error: "Quantity must be a whole number from 0 to 10000." };
    }
    data.quantityAvailable = quantity;
  }

  if (partial && Object.keys(data).length === 0) {
    return { error: "Send at least one of: name, price, quantityAvailable." };
  }

  return { data };
}

function publicItem(item) {
  return {
    id: item.id,
    stallId: item.stallId,
    name: item.name,
    price: item.price,
    quantityAvailable: item.quantityAvailable,
    soldOut: item.quantityAvailable <= 0,
    isActive: item.isActive,
  };
}

// Adds the stall's club name etc. to pre-orders (one lookup for all of them).
async function shapePreorders(preorders, { withStudent }) {
  const stallIds = [...new Set(preorders.map((p) => p.stallId))];
  const studentIds = [...new Set(preorders.map((p) => p.studentId))];

  const [stalls, students] = await Promise.all([
    prisma.fairStall.findMany({ where: { id: { in: stallIds } } }),
    withStudent
      ? prisma.user.findMany({
          where: { id: { in: studentIds } },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
  ]);

  const stallOf = new Map(stalls.map((stall) => [stall.id, stall]));
  const studentOf = new Map(students.map((student) => [student.id, student]));

  return preorders.map((preorder) => {
    const stall = stallOf.get(preorder.stallId);
    return {
      id: preorder.id,
      status: preorder.status,
      pickupCode: preorder.pickupCode,
      totalAmount: preorder.totalAmount,
      createdAt: preorder.createdAt,
      collectedAt: preorder.collectedAt,
      cancelledAt: preorder.cancelledAt,
      stall: stall
        ? {
            id: stall.id,
            clubName: stall.clubName,
            stallCode: stall.stallCode,
            fairName: stall.fairName,
          }
        : undefined,
      student: withStudent ? studentOf.get(preorder.studentId) : undefined,
      lines: preorder.lines.map((line) => ({
        itemName: line.itemName,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        lineTotal: line.lineTotal,
      })),
    };
  });
}

// ---------- Public: see stalls and menus ----------

// All active stalls, so students can pick one.
// GET /api/stall-preorders/stalls
router.get("/stalls", async (_req, res) => {
  try {
    const stalls = await prisma.fairStall.findMany({
      where: { status: "ACTIVE" },
      orderBy: { clubName: "asc" },
    });

    res.json({
      stalls: stalls.map((stall) => ({
        id: stall.id,
        fairName: stall.fairName,
        clubName: stall.clubName,
        stallCode: stall.stallCode,
      })),
    });
  } catch (error) {
    sendError(res, error, "Could not load the stalls.");
  }
});

// The menu of one stall (only items that are on the menu).
// GET /api/stall-preorders/stalls/5/menu
router.get("/stalls/:stallId/menu", async (req, res) => {
  try {
    const stallId = toId(req.params.stallId);
    if (!stallId) {
      return res.status(400).json({ error: "Invalid stall id." });
    }

    const stall = await prisma.fairStall.findUnique({ where: { id: stallId } });
    if (!stall || stall.status !== "ACTIVE") {
      return res.status(404).json({ error: "Stall not found." });
    }

    const items = await prisma.stallItem.findMany({
      where: { stallId, isActive: true },
      orderBy: { name: "asc" },
    });

    res.json({
      stall: { id: stall.id, clubName: stall.clubName, stallCode: stall.stallCode, fairName: stall.fairName },
      items: items.map(publicItem),
    });
  } catch (error) {
    sendError(res, error, "Could not load the menu.");
  }
});

// ---------- Representative: manage the menu ----------

// The rep's full item list, including removed items.
// GET /api/stall-preorders/stalls/5/items
router.get("/stalls/:stallId/items", requireLogin, async (req, res) => {
  try {
    const stall = await loadManagedStall(req.session.user, req.params.stallId);

    const items = await prisma.stallItem.findMany({
      where: { stallId: stall.id },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    });

    res.json({ items: items.map(publicItem) });
  } catch (error) {
    sendError(res, error, "Could not load the items.");
  }
});

// Add an item.
// POST /api/stall-preorders/stalls/5/items    Body: { name, price, quantityAvailable }
router.post("/stalls/:stallId/items", requireLogin, async (req, res) => {
  try {
    const stall = await loadManagedStall(req.session.user, req.params.stallId);
    mustBeActive(stall);

    const input = readItemInput(readBody(req), false);
    if (input.error) {
      return res.status(400).json({ error: input.error });
    }

    const item = await prisma.stallItem.create({
      data: { ...input.data, stallId: stall.id },
    });

    res.status(201).json({ item: publicItem(item) });
  } catch (error) {
    sendError(res, error, "Could not add the item.");
  }
});

// Loads an item and checks the user runs its stall.
async function loadManagedItem(user, itemIdValue) {
  const itemId = toId(itemIdValue);
  if (!itemId) throw new HttpError(400, "Invalid item id.");

  const item = await prisma.stallItem.findUnique({ where: { id: itemId } });
  if (!item) throw new HttpError(404, "Item not found.");

  const stall = await loadManagedStall(user, item.stallId);
  return { item, stall };
}

// Change name, price or quantity (send only what changes).
// PATCH /api/stall-preorders/items/9    Body: { "quantityAvailable": 40 }
router.patch("/items/:itemId", requireLogin, async (req, res) => {
  try {
    const { item, stall } = await loadManagedItem(req.session.user, req.params.itemId);
    mustBeActive(stall);

    const input = readItemInput(readBody(req), true);
    if (input.error) {
      return res.status(400).json({ error: input.error });
    }

    const updated = await prisma.stallItem.update({
      where: { id: item.id },
      data: input.data,
    });

    res.json({ item: publicItem(updated) });
  } catch (error) {
    sendError(res, error, "Could not update the item.");
  }
});

// Take an item off the menu. It is only hidden, so reservations that already
// include it keep working.
// DELETE /api/stall-preorders/items/9
router.delete("/items/:itemId", requireLogin, async (req, res) => {
  try {
    const { item } = await loadManagedItem(req.session.user, req.params.itemId);

    await prisma.stallItem.update({
      where: { id: item.id },
      data: { isActive: false },
    });

    res.json({ ok: true });
  } catch (error) {
    sendError(res, error, "Could not remove the item.");
  }
});

// ---------- Student: reserve items ----------

// Reserve items and get a pickup code.
// POST /api/stall-preorders
// Body: { "stallId": 5, "items": [ { "itemId": 9, "quantity": 2 }, ... ] }
router.post("/", requireLogin, async (req, res) => {
  try {
    const body = readBody(req);
    const user = req.session.user;

    const stallId = toId(body.stallId);
    if (!stallId) {
      return res.status(400).json({ error: "Choose a stall." });
    }

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return res.status(400).json({ error: "Choose at least one item." });
    }

    // Merge duplicates (same item twice) into one quantity.
    const wanted = new Map();
    for (const row of body.items) {
      const itemId = toId(row && row.itemId);
      const quantity = Number(row && row.quantity);

      if (!itemId || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_PER_ITEM) {
        return res.status(400).json({
          error: `Each item needs an itemId and a whole quantity from 1 to ${MAX_PER_ITEM}.`,
        });
      }
      wanted.set(itemId, (wanted.get(itemId) || 0) + quantity);
    }

    if (wanted.size > MAX_LINES_PER_PREORDER) {
      return res.status(400).json({
        error: `You can reserve at most ${MAX_LINES_PER_PREORDER} different items at once.`,
      });
    }
    for (const quantity of wanted.values()) {
      if (quantity > MAX_PER_ITEM) {
        return res.status(400).json({ error: `At most ${MAX_PER_ITEM} of one item.` });
      }
    }

    const stall = await prisma.fairStall.findUnique({ where: { id: stallId } });
    if (!stall || stall.status !== "ACTIVE") {
      return res.status(404).json({ error: "That stall is not taking pre-orders." });
    }

    const blocked = await blockedMessage(user.id);
    if (blocked) {
      return res.status(403).json({ error: blocked });
    }

    let preorder = null;

    // Retry only if the random code is taken at the very same moment.
    for (let attempt = 0; attempt < 5 && !preorder; attempt++) {
      const code = await makeUniqueCode();

      try {
        preorder = await prisma.$transaction(async (tx) => {
          const lines = [];
          let total = 0;

          for (const [itemId, quantity] of wanted) {
            // Take the stock. If another student got the last one first,
            // count is 0 and the WHOLE reservation is rolled back.
            const taken = await tx.stallItem.updateMany({
              where: {
                id: itemId,
                stallId,
                isActive: true,
                quantityAvailable: { gte: quantity },
              },
              data: { quantityAvailable: { decrement: quantity } },
            });

            if (taken.count === 0) {
              const item = await tx.stallItem.findFirst({ where: { id: itemId, stallId } });
              throw new HttpError(
                409,
                item && item.isActive
                  ? `Sorry, only ${item.quantityAvailable} of "${item.name}" left.`
                  : "One of the items is not on this stall's menu."
              );
            }

            const item = await tx.stallItem.findUnique({ where: { id: itemId } });
            const lineTotal = roundMoney(item.price * quantity);
            total += lineTotal;

            lines.push({
              stallItemId: item.id,
              itemName: item.name,
              quantity,
              unitPrice: item.price,
              lineTotal,
            });
          }

          return tx.stallPreorder.create({
            data: {
              stallId,
              studentId: user.id,
              pickupCode: code,
              totalAmount: roundMoney(total),
              status: "RESERVED",
              lines: { create: lines },
            },
            include: { lines: true },
          });
        });
      } catch (error) {
        if (error.code === "P2002") continue;
        throw error;
      }
    }

    if (!preorder) {
      throw new HttpError(500, "Could not reserve the items. Please try again.");
    }

    await sendNotice(
      user.id,
      "CampusBazaar: stall pre-order reserved",
      `Your pre-order at ${stall.clubName} (stall ${stall.stallCode}) is reserved.\n` +
        `Total: ${preorder.totalAmount} BDT. Pickup code: ${preorder.pickupCode}`
    );

    const [shaped] = await shapePreorders([preorder], { withStudent: false });
    res.status(201).json({ preorder: shaped });
  } catch (error) {
    sendError(res, error, "Could not reserve the items.");
  }
});

// My own pre-orders (with their pickup codes).
// GET /api/stall-preorders/my
router.get("/my", requireLogin, async (req, res) => {
  try {
    const preorders = await prisma.stallPreorder.findMany({
      where: { studentId: req.session.user.id },
      orderBy: { createdAt: "desc" },
      include: { lines: true },
    });

    res.json({ preorders: await shapePreorders(preorders, { withStudent: false }) });
  } catch (error) {
    sendError(res, error, "Could not load your pre-orders.");
  }
});

// Cancel before collecting. The stock goes back on the menu.
// PATCH /api/stall-preorders/12/cancel
router.patch("/:id/cancel", requireLogin, async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid pre-order id." });
    }

    const preorder = await prisma.stallPreorder.findUnique({
      where: { id },
      include: { lines: true },
    });
    if (!preorder || preorder.studentId !== req.session.user.id) {
      return res.status(404).json({ error: "Pre-order not found." });
    }
    if (preorder.status !== "RESERVED") {
      return res.status(400).json({ error: "Only a reserved pre-order can be cancelled." });
    }

    await prisma.$transaction(async (tx) => {
      const flipped = await tx.stallPreorder.updateMany({
        where: { id, status: "RESERVED" },
        data: { status: "CANCELLED", cancelledAt: new Date() },
      });
      if (flipped.count === 0) {
        throw new HttpError(400, "Only a reserved pre-order can be cancelled.");
      }

      for (const line of preorder.lines) {
        await tx.stallItem.update({
          where: { id: line.stallItemId },
          data: { quantityAvailable: { increment: line.quantity } },
        });
      }
    });

    res.json({ ok: true });
  } catch (error) {
    sendError(res, error, "Could not cancel the pre-order.");
  }
});

// ---------- Representative: pre-orders and code check ----------

// All pre-orders of the stall. Optional filter: ?status=RESERVED
// GET /api/stall-preorders/stalls/5/preorders
router.get("/stalls/:stallId/preorders", requireLogin, async (req, res) => {
  try {
    const stall = await loadManagedStall(req.session.user, req.params.stallId);

    const where = { stallId: stall.id };
    const status = String(req.query.status || "").toUpperCase();
    if (status) where.status = status;

    const preorders = await prisma.stallPreorder.findMany({
      where,
      orderBy: { createdAt: "asc" },
      include: { lines: true },
    });

    const shaped = await shapePreorders(preorders, { withStudent: true });

    // The rep checks codes typed by students, so the list does not need to show them.
    res.json({ preorders: shaped.map((p) => ({ ...p, pickupCode: undefined })) });
  } catch (error) {
    sendError(res, error, "Could not load the pre-orders.");
  }
});

// The student shows the code at the stall; the rep types it here.
// POST /api/stall-preorders/stalls/5/verify    Body: { "code": "123456" }
router.post("/stalls/:stallId/verify", requireLogin, async (req, res) => {
  try {
    const user = req.session.user;
    const stall = await loadManagedStall(user, req.params.stallId);
    const code = String(readBody(req).code || "").trim();

    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: "Enter the 6-digit pickup code." });
    }

    const preorder = await prisma.stallPreorder.findFirst({
      where: { stallId: stall.id, pickupCode: code },
      include: { lines: true },
    });

    if (!preorder) {
      return res.status(400).json({ error: "That code does not match any pre-order at this stall." });
    }
    if (preorder.status === "COLLECTED") {
      return res.status(400).json({ error: "This pre-order was already collected." });
    }
    if (preorder.status === "CANCELLED") {
      return res.status(400).json({ error: "This pre-order was cancelled." });
    }

    await prisma.$transaction(async (tx) => {
      // "Only if still RESERVED" stops two reps from collecting it twice.
      const flipped = await tx.stallPreorder.updateMany({
        where: { id: preorder.id, status: "RESERVED" },
        data: { status: "COLLECTED", collectedAt: new Date(), collectedBy: user.id },
      });
      if (flipped.count === 0) {
        throw new HttpError(400, "This pre-order was already handled.");
      }

      if (RECORD_SALE_ON_COLLECT) {
        await tx.stallSale.createMany({
          data: preorder.lines.map((line) => ({
            stallId: stall.id,
            itemName: line.itemName,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            totalAmount: line.lineTotal,
            recordedBy: user.id,
          })),
        });
      }
    });

    const done = await prisma.stallPreorder.findUnique({
      where: { id: preorder.id },
      include: { lines: true },
    });
    const [shaped] = await shapePreorders([done], { withStudent: true });
    res.json({ preorder: { ...shaped, pickupCode: undefined } });
  } catch (error) {
    sendError(res, error, "Could not verify the code.");
  }
});

module.exports = router;
