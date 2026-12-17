const service = require("./pickup.service");
const { sendError } = require("../shared/respond");

// Small summary of a bulk order for the seller's screen.
function shortBulkOrder(order) {
  return {
    id: order.id,
    status: order.status,
    itemName: order.itemName,
    quantity: order.quantity,
    completedAt: order.completedAt,
    noShowAt: order.noShowAt,
  };
}

// GET /api/seller/todays-orders
async function listTodaysOrders(req, res) {
  try {
    const orders = await service.listTodaysOrders(req.session.user.id);
    res.json({ orders });
  } catch (error) {
    sendError(res, error, "Could not load today's orders.");
  }
}

// PATCH /api/seller/bulk-orders/:id/verify   body: { code }
async function verifyBulkOrder(req, res) {
  try {
    const order = await service.verifyBulkOrder(
      Number(req.params.id),
      req.session.user.id,
      req.body
    );
    res.json({ order: shortBulkOrder(order) });
  } catch (error) {
    sendError(res, error, "Could not complete the order.");
  }
}

// PATCH /api/seller/bulk-orders/:id/no-show
async function markBulkNoShow(req, res) {
  try {
    const order = await service.markBulkNoShow(
      Number(req.params.id),
      req.session.user.id
    );
    res.json({ order: shortBulkOrder(order) });
  } catch (error) {
    sendError(res, error, "Could not record the no-show.");
  }
}

module.exports = { listTodaysOrders, verifyBulkOrder, markBulkNoShow };
