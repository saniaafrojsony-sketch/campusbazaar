// REPOSITORY: database access for bulk orders, discount tiers and settings.
const prisma = require("../../db");

// ---------- Admin settings ----------

// There is always one settings row (id = 1). Create it the first time.
function getSettings() {
  return prisma.bulkOrderSetting.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
}

function listTiers() {
  return prisma.bulkDiscountTier.findMany({ orderBy: { minQuantity: "asc" } });
}

// Replaces the minimum and the whole tier list in one transaction.
function saveSettings(minMeals, tiers) {
  return prisma.$transaction(async (tx) => {
    await tx.bulkOrderSetting.upsert({
      where: { id: 1 },
      update: { minMeals },
      create: { id: 1, minMeals },
    });
    await tx.bulkDiscountTier.deleteMany({});
    for (const tier of tiers) {
      await tx.bulkDiscountTier.create({ data: tier });
    }
  });
}

// ---------- Lookups ----------

function findListing(id) {
  return prisma.foodListing.findUnique({ where: { id } });
}

function findUser(id) {
  return prisma.user.findUnique({ where: { id } });
}

function findOrder(id) {
  return prisma.bulkOrder.findUnique({ where: { id }, include: { group: true } });
}

function createOrder(data) {
  return prisma.bulkOrder.create({ data });
}

function listOrdersForGroup(groupId) {
  return prisma.bulkOrder.findMany({
    where: { groupId },
    include: { group: true },
    orderBy: { placedAt: "desc" },
  });
}

// Every order of every group this user belongs to.
function listOrdersForUser(userId) {
  return prisma.bulkOrder.findMany({
    where: { group: { members: { some: { userId } } } },
    include: { group: true },
    orderBy: { placedAt: "desc" },
  });
}

function listOrdersForSeller(sellerId, status) {
  return prisma.bulkOrder.findMany({
    where: { sellerId, ...(status ? { status } : {}) },
    include: { group: true },
    orderBy: { pickupStart: "asc" },
  });
}

function isCodeFree(code) {
  return prisma.bulkOrder
    .findUnique({ where: { handoverCode: code } })
    .then((row) => !row);
}

// ---------- Decisions ----------

// ACCEPT: take the meals out of the listing's stock AND confirm the order,
// in one transaction. The stock update only matches if enough meals are left,
// so two accepts can never take the same meals.
// Returns false when there is not enough stock.
async function acceptOrder(order, handoverCode) {
  return prisma.$transaction(async (tx) => {
    const taken = await tx.foodListing.updateMany({
      where: {
        id: order.foodListingId,
        status: "OPEN",
        quantityLeft: { gte: order.quantity },
      },
      data: { quantityLeft: { decrement: order.quantity } },
    });

    if (taken.count === 0) {
      return false;
    }

    const confirmed = await tx.bulkOrder.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: { status: "ACCEPTED", handoverCode, decidedAt: new Date() },
    });

    if (confirmed.count === 0) {
      // Someone else changed the order at the same time: undo everything.
      throw new Error("ORDER_CHANGED");
    }
    return true;
  });
}

function declineOrder(id, reason) {
  return prisma.bulkOrder.updateMany({
    where: { id, status: "PENDING" },
    data: { status: "DECLINED", declineReason: reason, decidedAt: new Date() },
  });
}

// CANCEL: if the order was already accepted, the meals go back into stock.
function cancelOrder(order) {
  return prisma.$transaction(async (tx) => {
    const changed = await tx.bulkOrder.updateMany({
      where: { id: order.id, status: order.status },
      data: { status: "CANCELLED" },
    });
    if (changed.count === 0) {
      throw new Error("ORDER_CHANGED");
    }

    if (order.status === "ACCEPTED") {
      await tx.foodListing.update({
        where: { id: order.foodListingId },
        data: { quantityLeft: { increment: order.quantity } },
      });
    }
  });
}

module.exports = {
  getSettings,
  listTiers,
  saveSettings,
  findListing,
  findUser,
  findOrder,
  createOrder,
  listOrdersForGroup,
  listOrdersForUser,
  listOrdersForSeller,
  isCodeFree,
  acceptOrder,
  declineOrder,
  cancelOrder,
};
