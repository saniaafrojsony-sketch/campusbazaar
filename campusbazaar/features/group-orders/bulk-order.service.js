// SERVICE: the rules of group / bulk orders.
//
// The story:
//   1. The group leader places ONE bulk order (minimum meals, e.g. 20).
//   2. The discount tier set by the admin is worked out and saved.
//   3. The seller accepts or declines (capacity).
//   4. On accept a single 6-digit handover code is made; every member sees it.
//   5. At handover the seller verifies the code (see features/pickup-orders).
const AppError = require("../shared/AppError");
const { readWholeNumber, readMoney, roundMoney } = require("../shared/input");
const { makeUniqueSixDigitCode } = require("../shared/codes");
const { notifyUser } = require("../shared/notify");
const groupService = require("./group.service");
const repo = require("./bulk-order.repository");

const MAX_DISCOUNT_PERCENT = 100;

// ---------- Admin: minimum meals and discount tiers ----------

async function getRules() {
  const settings = await repo.getSettings();
  const tiers = await repo.listTiers();
  return { minMeals: settings.minMeals, tiers };
}

async function saveRules(input) {
  const minMeals = readWholeNumber(input.minMeals, "Minimum meals", 1);

  if (!Array.isArray(input.tiers)) {
    throw new AppError(400, "tiers must be a list like [{minQuantity, discountPercent}].");
  }

  const tiers = [];
  const seen = new Set();
  for (const tier of input.tiers) {
    const minQuantity = readWholeNumber(tier.minQuantity, "Tier quantity", 1);
    const discountPercent = readMoney(tier.discountPercent, "Discount percent", 0);

    if (discountPercent > MAX_DISCOUNT_PERCENT) {
      throw new AppError(400, "Discount percent cannot be more than 100.");
    }
    if (seen.has(minQuantity)) {
      throw new AppError(400, "Two tiers have the same quantity: " + minQuantity);
    }
    seen.add(minQuantity);
    tiers.push({ minQuantity, discountPercent });
  }

  await repo.saveSettings(minMeals, tiers);
  return getRules();
}

// The highest tier the quantity reaches. No tier reached = no discount.
function pickTier(tiers, quantity) {
  let best = null;
  for (const tier of tiers) {
    if (quantity >= tier.minQuantity) {
      if (!best || tier.minQuantity > best.minQuantity) {
        best = tier;
      }
    }
  }
  return best;
}

// ---------- What the browser receives ----------

// The single handover code is only shown once the order is confirmed.
function presentOrder(order, showCode) {
  const codeVisible = ["ACCEPTED", "COMPLETED"].includes(order.status);

  return {
    id: order.id,
    groupId: order.groupId,
    groupName: order.group ? order.group.name : null,
    foodListingId: order.foodListingId,
    itemName: order.itemName,
    quantity: order.quantity,
    unitPrice: order.unitPrice,
    subtotal: order.subtotal,
    discountPercent: order.discountPercent,
    discountAmount: order.discountAmount,
    totalAmount: order.totalAmount,
    status: order.status,
    declineReason: order.declineReason,
    pickupStart: order.pickupStart,
    pickupEnd: order.pickupEnd,
    consumeWithinHours: order.consumeWithinHours,
    placedAt: order.placedAt,
    handoverCode: showCode && codeVisible ? order.handoverCode : null,
  };
}

// ---------- Leader: place an order ----------

async function placeOrder(groupId, userId, input) {
  // Step 1: the person must be the leader of this group.
  const group = await groupService.getGroupForMember(groupId, userId);
  if (group.leaderId !== userId) {
    throw new AppError(403, "Only the group leader can place the bulk order.");
  }

  // Step 2: read the fields.
  const foodListingId = readWholeNumber(input.foodListingId, "Food listing", 1);
  const quantity = readWholeNumber(input.quantity, "Quantity", 1);

  // Step 3: the minimum number of meals.
  const rules = await getRules();
  if (quantity < rules.minMeals) {
    throw new AppError(400, `A bulk order needs at least ${rules.minMeals} meals.`);
  }

  // Step 4: the listing must exist and still be taking orders.
  const listing = await repo.findListing(foodListingId);
  if (!listing) {
    throw new AppError(404, "That food listing does not exist.");
  }
  if (listing.sellerId === userId) {
    throw new AppError(400, "You cannot order your own food.");
  }
  if (listing.status !== "OPEN" || new Date(listing.orderCutoff) <= new Date()) {
    throw new AppError(400, "This listing is closed.");
  }
  if (listing.quantityLeft < quantity) {
    throw new AppError(400, `Only ${listing.quantityLeft} meals are left.`);
  }

  // Step 5: a blocked buyer (too many no-shows) cannot order.
  const leader = await repo.findUser(userId);
  if (leader.blockedUntil && leader.blockedUntil > new Date()) {
    throw new AppError(
      403,
      "Your account is blocked from ordering until " +
        new Date(leader.blockedUntil).toLocaleString() +
        "."
    );
  }

  // Step 6: work out the price and the automatic discount.
  const subtotal = roundMoney(quantity * listing.price);
  const tier = pickTier(rules.tiers, quantity);
  const discountPercent = tier ? tier.discountPercent : 0;
  const discountAmount = roundMoney((subtotal * discountPercent) / 100);
  const totalAmount = roundMoney(subtotal - discountAmount);

  // Step 7: save it as PENDING and tell the seller.
  const order = await repo.createOrder({
    groupId,
    placedById: userId,
    sellerId: listing.sellerId,
    foodListingId: listing.id,
    itemName: listing.name,
    quantity,
    unitPrice: listing.price,
    subtotal,
    discountPercent,
    discountAmount,
    totalAmount,
    status: "PENDING",
    pickupStart: listing.pickupStart,
    pickupEnd: listing.pickupEnd,
    consumeWithinHours: listing.consumeWithinHours,
  });

  await notifyUser(
    listing.sellerId,
    "New bulk order",
    `${group.name} wants ${quantity} x ${listing.name} (total ${totalAmount}). ` +
      "Please accept or decline it based on your capacity."
  );

  return presentOrder(order, true);
}

// ---------- Members: see orders ----------

async function listGroupOrders(groupId, userId) {
  await groupService.getGroupForMember(groupId, userId);
  const orders = await repo.listOrdersForGroup(groupId);
  return orders.map((order) => presentOrder(order, true));
}

async function listMyOrders(userId) {
  const orders = await repo.listOrdersForUser(userId);
  return orders.map((order) => presentOrder(order, true));
}

// ---------- Seller: accept or decline ----------

async function loadSellerOrder(orderId, sellerId) {
  const order = await repo.findOrder(orderId);
  if (!order || order.sellerId !== sellerId) {
    throw new AppError(404, "Bulk order not found.");
  }
  return order;
}

async function listSellerOrders(sellerId, status) {
  const orders = await repo.listOrdersForSeller(sellerId, status);
  // The seller never sees the code; they type what the group shows them.
  return orders.map((order) => presentOrder(order, false));
}

async function tellGroup(order, title, message) {
  const memberIds = await groupService.listMemberIds(order.groupId);
  for (const memberId of memberIds) {
    await notifyUser(memberId, title, message);
  }
}

async function acceptOrder(orderId, sellerId) {
  const order = await loadSellerOrder(orderId, sellerId);

  if (order.status !== "PENDING") {
    throw new AppError(400, "Only a pending order can be accepted.");
  }
  if (new Date(order.pickupEnd) <= new Date()) {
    throw new AppError(400, "The pickup window of this order has already ended.");
  }

  // One code for the whole group. It must not clash with another bulk order.
  const code = await makeUniqueSixDigitCode(repo.isCodeFree);

  let accepted;
  try {
    accepted = await repo.acceptOrder(order, code);
  } catch (error) {
    if (error.message === "ORDER_CHANGED") {
      throw new AppError(409, "This order was just changed. Please reload.");
    }
    throw error;
  }

  if (!accepted) {
    throw new AppError(
      409,
      "You do not have enough meals left in this listing to accept the order."
    );
  }

  await tellGroup(
    order,
    "Bulk order confirmed",
    `Your group order of ${order.quantity} x ${order.itemName} was accepted. ` +
      `Total: ${order.totalAmount}. Handover code: ${code}. ` +
      "Show this one code to the seller at pickup."
  );

  const updated = await repo.findOrder(orderId);
  return presentOrder(updated, false);
}

async function declineOrder(orderId, sellerId, input) {
  const order = await loadSellerOrder(orderId, sellerId);

  if (order.status !== "PENDING") {
    throw new AppError(400, "Only a pending order can be declined.");
  }

  const reason = String(input.reason || "").trim() || "Seller cannot take this order.";
  const result = await repo.declineOrder(orderId, reason);
  if (result.count === 0) {
    throw new AppError(409, "This order was just changed. Please reload.");
  }

  await tellGroup(
    order,
    "Bulk order declined",
    `Your group order of ${order.quantity} x ${order.itemName} was declined. Reason: ${reason}`
  );

  const updated = await repo.findOrder(orderId);
  return presentOrder(updated, false);
}

// ---------- Leader: cancel ----------

async function cancelOrder(orderId, userId) {
  const order = await repo.findOrder(orderId);
  if (!order) {
    throw new AppError(404, "Bulk order not found.");
  }

  const group = await groupService.getGroupForMember(order.groupId, userId);
  if (group.leaderId !== userId) {
    throw new AppError(403, "Only the group leader can cancel the order.");
  }

  const canCancelPending = order.status === "PENDING";
  const canCancelAccepted =
    order.status === "ACCEPTED" && new Date(order.pickupStart) > new Date();
  if (!canCancelPending && !canCancelAccepted) {
    throw new AppError(400, "This order can no longer be cancelled.");
  }

  try {
    await repo.cancelOrder(order);
  } catch (error) {
    if (error.message === "ORDER_CHANGED") {
      throw new AppError(409, "This order was just changed. Please reload.");
    }
    throw error;
  }

  await notifyUser(
    order.sellerId,
    "Bulk order cancelled",
    `${group.name} cancelled the order of ${order.quantity} x ${order.itemName}.`
  );

  const updated = await repo.findOrder(orderId);
  return presentOrder(updated, true);
}

module.exports = {
  getRules,
  saveRules,
  placeOrder,
  listGroupOrders,
  listMyOrders,
  listSellerOrders,
  acceptOrder,
  declineOrder,
  cancelOrder,
};
