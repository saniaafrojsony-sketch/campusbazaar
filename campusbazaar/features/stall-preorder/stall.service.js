// SERVICE: rules for stall menus and pre-orders.
//
// Words used here:
//   approved club = a FairStall whose status is "ACTIVE"
//   rep           = the user saved as FairStall.repId (the admin may also act)
const AppError = require("../shared/AppError");
const { readWholeNumber, readMoney, roundMoney } = require("../shared/input");
const { makeSixDigitCode } = require("../shared/codes");
const repo = require("./stall.repository");

// ---------- Checks used by many functions ----------

async function loadStall(stallId) {
  const stall = await repo.findStall(stallId);
  if (!stall) {
    throw new AppError(404, "Stall not found.");
  }
  return stall;
}

// Only the rep of this stall (or the admin) may manage it.
async function loadStallForRep(stallId, user) {
  const stall = await loadStall(stallId);
  const isRep = stall.repId === user.id;
  const isAdmin = user.role === "ADMIN";

  if (!isRep && !isAdmin) {
    throw new AppError(403, "Only this stall's club representative can do this.");
  }
  if (stall.status !== "ACTIVE") {
    throw new AppError(400, "This club stall is not approved (active) yet.");
  }
  return stall;
}

// ---------- Public: stalls and menus ----------

async function listStalls() {
  const stalls = await repo.listActiveStalls();
  return stalls.map((stall) => ({
    id: stall.id,
    clubName: stall.clubName,
    fairName: stall.fairName,
    stallCode: stall.stallCode,
  }));
}

function listMyStalls(user) {
  return repo.listStallsOfRep(user.id);
}

async function getMenu(stallId) {
  const stall = await loadStall(stallId);
  const items = await repo.listMenu(stallId, true);
  const setting = await repo.findSetting(stallId);

  return {
    stall: { id: stall.id, clubName: stall.clubName, fairName: stall.fairName },
    preorderOpen: isPreorderOpen(stall, setting),
    closesAt: setting ? setting.closesAt : null,
    items,
  };
}

function isPreorderOpen(stall, setting) {
  if (stall.status !== "ACTIVE") {
    return false;
  }
  if (!setting) {
    return true; // open until the rep says otherwise
  }
  if (!setting.isOpen) {
    return false;
  }
  if (setting.closesAt && new Date(setting.closesAt) <= new Date()) {
    return false;
  }
  return true;
}

// ---------- Rep: manage the menu ----------

async function addMenuItem(stallId, user, input) {
  await loadStallForRep(stallId, user);

  const name = String(input.name || "").trim();
  if (!name) {
    throw new AppError(400, "Item name is required.");
  }
  const price = readMoney(input.price, "Price", 0);
  const quantityAvailable = readWholeNumber(input.quantityAvailable, "Quantity", 0);

  return repo.createMenuItem({ stallId, name, price, quantityAvailable });
}

async function updateMenuItem(stallId, itemId, user, input) {
  await loadStallForRep(stallId, user);

  const item = await repo.findMenuItem(itemId);
  if (!item || item.stallId !== stallId) {
    throw new AppError(404, "Menu item not found.");
  }

  // Only change the fields that were sent.
  const data = {};
  if (input.name !== undefined) {
    const name = String(input.name).trim();
    if (!name) {
      throw new AppError(400, "Item name cannot be empty.");
    }
    data.name = name;
  }
  if (input.price !== undefined) {
    data.price = readMoney(input.price, "Price", 0);
  }
  if (input.quantityAvailable !== undefined) {
    data.quantityAvailable = readWholeNumber(input.quantityAvailable, "Quantity", 0);
  }
  if (input.isActive !== undefined) {
    data.isActive = input.isActive === true || input.isActive === "true";
  }

  return repo.updateMenuItem(itemId, data);
}

// "Delete" only hides the item, so old pre-orders keep their history.
async function hideMenuItem(stallId, itemId, user) {
  return updateMenuItem(stallId, itemId, user, { isActive: false });
}

async function listFullMenu(stallId, user) {
  await loadStallForRep(stallId, user);
  return repo.listMenu(stallId, false);
}

async function savePreorderSetting(stallId, user, input) {
  await loadStallForRep(stallId, user);

  const isOpen = !(input.isOpen === false || input.isOpen === "false");
  let closesAt = null;
  if (input.closesAt) {
    closesAt = new Date(input.closesAt);
    if (Number.isNaN(closesAt.getTime())) {
      throw new AppError(400, "closesAt must be a valid date and time.");
    }
  }

  return repo.saveSetting(stallId, isOpen, closesAt);
}

// ---------- Student: reserve items ----------

function presentPreOrder(preOrder) {
  return {
    id: preOrder.id,
    stallId: preOrder.stallId,
    pickupCode: preOrder.pickupCode,
    status: preOrder.status,
    totalAmount: preOrder.totalAmount,
    createdAt: preOrder.createdAt,
    collectedAt: preOrder.collectedAt,
    items: preOrder.items.map((item) => ({
      name: item.name,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
    })),
  };
}

async function placePreOrder(stallId, studentId, input) {
  // Step 1: the stall must be approved and still taking pre-orders.
  const stall = await loadStall(stallId);
  const setting = await repo.findSetting(stallId);
  if (!isPreorderOpen(stall, setting)) {
    throw new AppError(400, "Pre-orders are closed for this stall.");
  }

  // Step 2: read the list of { menuItemId, quantity }, adding up duplicates.
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new AppError(400, "Choose at least one item.");
  }

  const wanted = new Map(); // menuItemId -> quantity
  for (const entry of input.items) {
    const menuItemId = readWholeNumber(entry.menuItemId, "Menu item", 1);
    const quantity = readWholeNumber(entry.quantity, "Quantity", 1);
    wanted.set(menuItemId, (wanted.get(menuItemId) || 0) + quantity);
  }

  // Step 3: every item must exist, belong to this stall and be on the menu.
  const menuItems = await repo.findMenuItems(stallId, [...wanted.keys()]);
  if (menuItems.length !== wanted.size) {
    throw new AppError(400, "One of the items is not on this stall's menu.");
  }

  const items = [];
  let totalAmount = 0;
  for (const menuItem of menuItems) {
    const quantity = wanted.get(menuItem.id);

    if (!menuItem.isActive) {
      throw new AppError(400, `"${menuItem.name}" is not available.`);
    }
    if (menuItem.quantityAvailable < quantity) {
      throw new AppError(
        409,
        `Only ${menuItem.quantityAvailable} of "${menuItem.name}" left.`
      );
    }

    items.push({
      menuItemId: menuItem.id,
      name: menuItem.name,
      unitPrice: menuItem.price,
      quantity,
    });
    totalAmount += menuItem.price * quantity;
  }
  totalAmount = roundMoney(totalAmount);

  // Step 4: reserve (lower the quantities and save). Try again if the random
  // 6-digit code happens to exist already.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const preOrder = await repo.createPreOrder({
        stallId,
        studentId,
        pickupCode: makeSixDigitCode(),
        totalAmount,
        items,
      });
      return presentPreOrder(preOrder);
    } catch (error) {
      if (error.code === "P2002") {
        continue; // code already used, try another
      }
      if (String(error.message).startsWith("OUT_OF_STOCK:")) {
        const itemName = error.message.slice("OUT_OF_STOCK:".length);
        throw new AppError(409, `Sorry, "${itemName}" just ran out.`);
      }
      throw error;
    }
  }

  throw new AppError(500, "Could not create a pickup code. Please try again.");
}

async function listMyPreOrders(studentId) {
  const preOrders = await repo.listPreOrdersForStudent(studentId);
  return preOrders.map(presentPreOrder);
}

async function cancelPreOrder(preOrderId, studentId) {
  const preOrder = await repo.findPreOrder(preOrderId);
  if (!preOrder || preOrder.studentId !== studentId) {
    throw new AppError(404, "Pre-order not found.");
  }
  if (preOrder.status !== "RESERVED") {
    throw new AppError(400, "Only a reserved pre-order can be cancelled.");
  }

  try {
    await repo.cancelPreOrder(preOrder);
  } catch (error) {
    if (error.message === "ORDER_CHANGED") {
      throw new AppError(409, "This pre-order was just changed. Please reload.");
    }
    throw error;
  }

  return presentPreOrder(await repo.findPreOrder(preOrderId));
}

// ---------- Rep: see and verify pre-orders ----------

async function listStallPreOrders(stallId, user, status) {
  await loadStallForRep(stallId, user);
  const preOrders = await repo.listPreOrdersForStall(stallId, status);

  // The rep sees the code too (it is also on the student's screen).
  return preOrders.map(presentPreOrder);
}

// The student shows the code at the stall; the rep types it in.
async function verifyPickupCode(stallId, user, input) {
  await loadStallForRep(stallId, user);

  const code = String(input.code || "").trim();
  if (!/^\d{6}$/.test(code)) {
    throw new AppError(400, "Enter the 6-digit pickup code.");
  }

  const preOrder = await repo.findPreOrderByCode(stallId, code);
  if (!preOrder) {
    throw new AppError(400, "That code does not match any pre-order at this stall.");
  }
  if (preOrder.status === "COLLECTED") {
    throw new AppError(400, "This pre-order was already collected.");
  }
  if (preOrder.status === "CANCELLED") {
    throw new AppError(400, "This pre-order was cancelled.");
  }

  try {
    await repo.collectPreOrder(preOrder, user.id);
  } catch (error) {
    if (error.message === "ORDER_CHANGED") {
      throw new AppError(409, "This pre-order was just changed. Please reload.");
    }
    throw error;
  }

  return presentPreOrder(await repo.findPreOrder(preOrder.id));
}

module.exports = {
  listStalls,
  listMyStalls,
  getMenu,
  addMenuItem,
  updateMenuItem,
  hideMenuItem,
  listFullMenu,
  savePreorderSetting,
  placePreOrder,
  listMyPreOrders,
  cancelPreOrder,
  listStallPreOrders,
  verifyPickupCode,
};
