// CONTROLLER: reads the request, calls the service, sends the answer.
const service = require("./bulk-order.service");
const { sendError } = require("../shared/respond");

// GET /api/bulk-rules  -> { minMeals, tiers }
async function getRules(req, res) {
  try {
    res.json(await service.getRules());
  } catch (error) {
    sendError(res, error, "Could not load the bulk order rules.");
  }
}

// PUT /api/admin/bulk-rules   body: { minMeals, tiers: [{minQuantity, discountPercent}] }
async function saveRules(req, res) {
  try {
    res.json(await service.saveRules(req.body));
  } catch (error) {
    sendError(res, error, "Could not save the bulk order rules.");
  }
}

// POST /api/groups/:id/bulk-orders   body: { foodListingId, quantity }
async function placeOrder(req, res) {
  try {
    const order = await service.placeOrder(
      Number(req.params.id),
      req.session.user.id,
      req.body
    );
    res.status(201).json({ order });
  } catch (error) {
    sendError(res, error, "Could not place the bulk order.");
  }
}

// GET /api/groups/:id/bulk-orders
async function listGroupOrders(req, res) {
  try {
    const orders = await service.listGroupOrders(
      Number(req.params.id),
      req.session.user.id
    );
    res.json({ orders });
  } catch (error) {
    sendError(res, error, "Could not load the group orders.");
  }
}

// GET /api/my-bulk-orders
async function listMyOrders(req, res) {
  try {
    const orders = await service.listMyOrders(req.session.user.id);
    res.json({ orders });
  } catch (error) {
    sendError(res, error, "Could not load your group orders.");
  }
}

// PATCH /api/bulk-orders/:id/cancel
async function cancelOrder(req, res) {
  try {
    const order = await service.cancelOrder(
      Number(req.params.id),
      req.session.user.id
    );
    res.json({ order });
  } catch (error) {
    sendError(res, error, "Could not cancel the order.");
  }
}

// GET /api/seller/bulk-orders?status=PENDING
async function listSellerOrders(req, res) {
  try {
    const status = req.query.status ? String(req.query.status).toUpperCase() : null;
    const orders = await service.listSellerOrders(req.session.user.id, status);
    res.json({ orders });
  } catch (error) {
    sendError(res, error, "Could not load bulk orders.");
  }
}

// PATCH /api/seller/bulk-orders/:id/accept
async function acceptOrder(req, res) {
  try {
    const order = await service.acceptOrder(Number(req.params.id), req.session.user.id);
    res.json({ order });
  } catch (error) {
    sendError(res, error, "Could not accept the order.");
  }
}

// PATCH /api/seller/bulk-orders/:id/decline   body: { reason }
async function declineOrder(req, res) {
  try {
    const order = await service.declineOrder(
      Number(req.params.id),
      req.session.user.id,
      req.body
    );
    res.json({ order });
  } catch (error) {
    sendError(res, error, "Could not decline the order.");
  }
}

module.exports = {
  getRules,
  saveRules,
  placeOrder,
  listGroupOrders,
  listMyOrders,
  cancelOrder,
  listSellerOrders,
  acceptOrder,
  declineOrder,
};
