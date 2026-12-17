// REPOSITORY: database access for "today's orders" and bulk-order pickup.
const prisma = require("../../db");

// Single-student orders (groupmate's table) of one seller in a time range.
function listFoodOrders(sellerId, from, to) {
  return prisma.foodOrder.findMany({
    where: { sellerId, pickupStart: { gte: from, lt: to } },
    include: {
      student: { select: { id: true, name: true } },
      foodListing: { select: { consumeWithinHours: true, pickupPoint: true } },
    },
  });
}

// Bulk orders of one seller in a time range (only confirmed ones).
function listBulkOrders(sellerId, from, to) {
  return prisma.bulkOrder.findMany({
    where: {
      sellerId,
      pickupStart: { gte: from, lt: to },
      status: { in: ["ACCEPTED", "COMPLETED", "NO_SHOW"] },
    },
    include: { group: true },
  });
}

function findBulkOrder(id) {
  return prisma.bulkOrder.findUnique({ where: { id }, include: { group: true } });
}

function findMemberRows(groupId) {
  return prisma.orderGroupMember.findMany({ where: { groupId } });
}

function findUser(id) {
  return prisma.user.findUnique({ where: { id } });
}

function findPlatformSetting() {
  return prisma.platformSetting.findUnique({ where: { id: 1 } });
}

// Only an ACCEPTED order can become COMPLETED (the status is in the "where").
function completeBulkOrder(id) {
  return prisma.bulkOrder.updateMany({
    where: { id, status: "ACCEPTED" },
    data: { status: "COMPLETED", completedAt: new Date() },
  });
}

// No-show: mark the order, write the log, and add one missed pickup to the
// leader. Stock is NOT returned (the seller already prepared the food).
// Returns the leader's new missed count and block date.
function markBulkNoShow(order, leader, limit, blockDays) {
  return prisma.$transaction(async (tx) => {
    const changed = await tx.bulkOrder.updateMany({
      where: { id: order.id, status: "ACCEPTED" },
      data: { status: "NO_SHOW", noShowAt: new Date() },
    });
    if (changed.count === 0) {
      throw new Error("ORDER_CHANGED");
    }

    const missedCount = (leader.missedPickupCount || 0) + 1;
    const blockedUntil =
      missedCount >= limit
        ? new Date(Date.now() + blockDays * 24 * 60 * 60 * 1000)
        : leader.blockedUntil;

    await tx.noShowLog.create({
      data: {
        studentId: leader.id,
        orderRef: `BULK-${order.id}`,
        recordedBy: order.sellerId,
      },
    });

    await tx.user.update({
      where: { id: leader.id },
      data: { missedPickupCount: missedCount, blockedUntil },
    });

    return { missedCount, blockedUntil };
  });
}

module.exports = {
  listFoodOrders,
  listBulkOrders,
  findBulkOrder,
  findMemberRows,
  findUser,
  findPlatformSetting,
  completeBulkOrder,
  markBulkNoShow,
};
