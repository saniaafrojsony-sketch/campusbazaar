// CONTROLLER: reads the request, calls the service, sends the answer.
const service = require("./stall.service");
const { sendError } = require("../shared/respond");

const stallId = (req) => Number(req.params.stallId);

// GET /api/stalls
async function listStalls(req, res) {
  try {
    res.json({ stalls: await service.listStalls() });
  } catch (error) {
    sendError(res, error, "Could not load stalls.");
  }
}

// GET /api/my-stalls   (stalls where I am the club rep)
async function listMyStalls(req, res) {
  try {
    res.json({ stalls: await service.listMyStalls(req.session.user) });
  } catch (error) {
    sendError(res, error, "Could not load your stalls.");
  }
}

// GET /api/stalls/:stallId/menu   (what students see)
async function getMenu(req, res) {
  try {
    res.json(await service.getMenu(stallId(req)));
  } catch (error) {
    sendError(res, error, "Could not load the menu.");
  }
}

// GET /api/stalls/:stallId/menu/manage   (rep: includes hidden items)
async function listFullMenu(req, res) {
  try {
    const items = await service.listFullMenu(stallId(req), req.session.user);
    res.json({ items });
  } catch (error) {
    sendError(res, error, "Could not load the menu.");
  }
}

// POST /api/stalls/:stallId/menu   body: { name, price, quantityAvailable }
async function addMenuItem(req, res) {
  try {
    const item = await service.addMenuItem(stallId(req), req.session.user, req.body);
    res.status(201).json({ item });
  } catch (error) {
    sendError(res, error, "Could not add the item.");
  }
}

// PATCH /api/stalls/:stallId/menu/:itemId
async function updateMenuItem(req, res) {
  try {
    const item = await service.updateMenuItem(
      stallId(req),
      Number(req.params.itemId),
      req.session.user,
      req.body
    );
    res.json({ item });
  } catch (error) {
    sendError(res, error, "Could not update the item.");
  }
}

// DELETE /api/stalls/:stallId/menu/:itemId   (hides the item)
async function hideMenuItem(req, res) {
  try {
    const item = await service.hideMenuItem(
      stallId(req),
      Number(req.params.itemId),
      req.session.user
    );
    res.json({ item });
  } catch (error) {
    sendError(res, error, "Could not remove the item.");
  }
}

// PUT /api/stalls/:stallId/preorder-settings   body: { isOpen, closesAt }
async function savePreorderSetting(req, res) {
  try {
    const setting = await service.savePreorderSetting(
      stallId(req),
      req.session.user,
      req.body
    );
    res.json({ setting });
  } catch (error) {
    sendError(res, error, "Could not save the pre-order settings.");
  }
}

// POST /api/stalls/:stallId/pre-orders   body: { items: [{ menuItemId, quantity }] }
async function placePreOrder(req, res) {
  try {
    const preOrder = await service.placePreOrder(
      stallId(req),
      req.session.user.id,
      req.body
    );
    res.status(201).json({ preOrder });
  } catch (error) {
    sendError(res, error, "Could not place the pre-order.");
  }
}

// GET /api/my-pre-orders
async function listMyPreOrders(req, res) {
  try {
    res.json({ preOrders: await service.listMyPreOrders(req.session.user.id) });
  } catch (error) {
    sendError(res, error, "Could not load your pre-orders.");
  }
}

// PATCH /api/pre-orders/:id/cancel
async function cancelPreOrder(req, res) {
  try {
    const preOrder = await service.cancelPreOrder(
      Number(req.params.id),
      req.session.user.id
    );
    res.json({ preOrder });
  } catch (error) {
    sendError(res, error, "Could not cancel the pre-order.");
  }
}

// GET /api/stalls/:stallId/pre-orders?status=RESERVED   (rep)
async function listStallPreOrders(req, res) {
  try {
    const status = req.query.status ? String(req.query.status).toUpperCase() : null;
    const preOrders = await service.listStallPreOrders(
      stallId(req),
      req.session.user,
      status
    );
    res.json({ preOrders });
  } catch (error) {
    sendError(res, error, "Could not load the pre-orders.");
  }
}

// POST /api/stalls/:stallId/pre-orders/verify   body: { code }   (rep)
async function verifyPickupCode(req, res) {
  try {
    const preOrder = await service.verifyPickupCode(
      stallId(req),
      req.session.user,
      req.body
    );
    res.json({ preOrder });
  } catch (error) {
    sendError(res, error, "Could not verify the code.");
  }
}

module.exports = {
  listStalls,
  listMyStalls,
  getMenu,
  listFullMenu,
  addMenuItem,
  updateMenuItem,
  hideMenuItem,
  savePreorderSetting,
  placePreOrder,
  listMyPreOrders,
  cancelPreOrder,
  listStallPreOrders,
  verifyPickupCode,
};
