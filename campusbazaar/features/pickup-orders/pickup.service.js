// SERVICE: pickup verification and the seller's order list.
//
// Already done by your groupmates (single-student orders):
//   PATCH /api/seller/orders/:id/verify    -> checks the 6-digit code
//   PATCH /api/seller/orders/:id/no-show   -> only after the pickup window
// What is added here:
//   - one time-sorted list of TODAY's orders (single + bulk together)
//   - the same verify / no-show steps for BULK orders
//   - a "consume within" notice on every row
const AppError = require("../shared/AppError");
const { notifyUser } = require("../shared/notify");
const repo = require("./pickup.repository");

// ---------- Today's orders ----------

// Start and end of "today" on the server's clock.
// (Set TZ=Asia/Dhaka in .env if the server runs in another time zone.)
function todayRange() {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  const to = new Date(from.getTime() + 24 * 60 * 60 * 1000);
  return { from, to };
}

function consumeNotice(hours) {
  if (!hours) {
    return null;
  }
  return `Consume within ${hours} hour${hours === 1 ? "" : "s"} of pickup.`;
}

// Can the seller press "No-show" now? Only for an open order whose
// pickup window has ended.
function canMarkNoShow(isOpen, pickupEnd) {
  return isOpen && new Date(pickupEnd) <= new Date();
}

async function listTodaysOrders(sellerId) {
  const { from, to } = todayRange();
  const foodOrders = await repo.listFoodOrders(sellerId, from, to);
  const bulkOrders = await repo.listBulkOrders(sellerId, from, to);
  const rows = [];

  // Single orders -> rows. Actions point to your groupmates' endpoints.
  for (const order of foodOrders) {
    const isOpen = order.status === "PLACED";
    rows.push({
      kind: "SINGLE",
      id: order.id,
      itemName: order.itemName,
      quantity: order.quantity,
      customer: order.student.name,
      totalAmount: order.totalAmount,
      status: order.status,
      pickupStart: order.pickupStart,
      pickupEnd: order.pickupEnd,
      pickupPoint: order.foodListing.pickupPoint,
      consumeWithinNotice: consumeNotice(order.foodListing.consumeWithinHours),
      canVerify: isOpen,
      canMarkNoShow: canMarkNoShow(isOpen, order.pickupEnd),
      verifyUrl: `/api/seller/orders/${order.id}/verify`,
      noShowUrl: `/api/seller/orders/${order.id}/no-show`,
    });
  }

  // Bulk orders -> rows. Actions point to the endpoints in this feature.
  for (const order of bulkOrders) {
    const isOpen = order.status === "ACCEPTED";
    rows.push({
      kind: "BULK",
      id: order.id,
      itemName: order.itemName,
      quantity: order.quantity,
      customer: "Group: " + order.group.name,
      totalAmount: order.totalAmount,
      status: order.status,
      pickupStart: order.pickupStart,
      pickupEnd: order.pickupEnd,
      pickupPoint: null,
      consumeWithinNotice: consumeNotice(order.consumeWithinHours),
      canVerify: isOpen,
      canMarkNoShow: canMarkNoShow(isOpen, order.pickupEnd),
      verifyUrl: `/api/seller/bulk-orders/${order.id}/verify`,
      noShowUrl: `/api/seller/bulk-orders/${order.id}/no-show`,
    });
  }

  // Earliest pickup first.
  rows.sort((a, b) => new Date(a.pickupStart) - new Date(b.pickupStart));
  return rows;
}

// ---------- Bulk order: verify the code ----------

async function loadSellerBulkOrder(id, sellerId) {
  const order = await repo.findBulkOrder(id);
  if (!order || order.sellerId !== sellerId) {
    throw new AppError(404, "Bulk order not found.");
  }
  return order;
}

async function tellMembers(order, title, message) {
  const rows = await repo.findMemberRows(order.groupId);
  for (const row of rows) {
    await notifyUser(row.userId, title, message);
  }
}

async function verifyBulkOrder(id, sellerId, input) {
  const order = await loadSellerBulkOrder(id, sellerId);
  const code = String(input.code || "").trim();

  if (order.status !== "ACCEPTED") {
    throw new AppError(400, "This order is not waiting for pickup.");
  }
  if (!/^\d{6}$/.test(code)) {
    throw new AppError(400, "Enter the 6-digit handover code.");
  }
  if (code !== order.handoverCode) {
    throw new AppError(400, "That code does not match this order.");
  }

  const result = await repo.completeBulkOrder(id);
  if (result.count === 0) {
    throw new AppError(409, "This order was just changed. Please reload.");
  }

  await tellMembers(
    order,
    "Group order collected",
    `Your group order of ${order.quantity} x ${order.itemName} was handed over. Enjoy!`
  );

  return repo.findBulkOrder(id);
}

// ---------- Bulk order: mark no-show ----------

async function markBulkNoShow(id, sellerId) {
  const order = await loadSellerBulkOrder(id, sellerId);

  if (order.status !== "ACCEPTED") {
    throw new AppError(400, "This order is not waiting for pickup.");
  }
  if (new Date(order.pickupEnd) > new Date()) {
    throw new AppError(400, "You can only mark a no-show after the pickup window ends.");
  }

  // The person who placed the order (the leader) gets the missed pickup,
  // using the same limit and block days as single orders.
  const leader = await repo.findUser(order.placedById);
  const settings = await repo.findPlatformSetting();
  const limit = (settings && settings.buyerNoShowLimit) || 3;
  const blockDays = (settings && settings.buyerBlockDays) || 7;

  let result;
  try {
    result = await repo.markBulkNoShow(order, leader, limit, blockDays);
  } catch (error) {
    if (error.message === "ORDER_CHANGED") {
      throw new AppError(409, "This order was just changed. Please reload.");
    }
    throw error;
  }

  await tellMembers(
    order,
    "Group order not collected",
    `Your group order of ${order.quantity} x ${order.itemName} was not collected ` +
      "in the pickup window and was marked as a no-show."
  );

  if (result.missedCount >= limit) {
    await notifyUser(
      leader.id,
      "Ordering blocked",
      `You have ${result.missedCount} missed pickups, so ordering is blocked until ` +
        `${new Date(result.blockedUntil).toLocaleString()}.`
    );
  }

  return repo.findBulkOrder(id);
}

module.exports = { listTodaysOrders, verifyBulkOrder, markBulkNoShow };
