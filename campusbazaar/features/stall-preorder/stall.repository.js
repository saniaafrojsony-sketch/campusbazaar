// REPOSITORY: database access for stall menus and pre-orders.
const prisma = require("../../db");

// ---------- Stalls (table made by your groupmate; we only read it) ----------

function findStall(id) {
  return prisma.fairStall.findUnique({ where: { id } });
}

function listActiveStalls() {
  return prisma.fairStall.findMany({
    where: { status: "ACTIVE" },
    orderBy: { clubName: "asc" },
  });
}

function listStallsOfRep(repId) {
  return prisma.fairStall.findMany({ where: { repId }, orderBy: { id: "asc" } });
}

// ---------- Pre-order settings ----------

function findSetting(stallId) {
  return prisma.stallPreorderSetting.findUnique({ where: { stallId } });
}

function saveSetting(stallId, isOpen, closesAt) {
  return prisma.stallPreorderSetting.upsert({
    where: { stallId },
    update: { isOpen, closesAt },
    create: { stallId, isOpen, closesAt },
  });
}

// ---------- Menu ----------

function listMenu(stallId, onlyActive) {
  return prisma.stallMenuItem.findMany({
    where: { stallId, ...(onlyActive ? { isActive: true } : {}) },
    orderBy: { id: "asc" },
  });
}

function findMenuItem(id) {
  return prisma.stallMenuItem.findUnique({ where: { id } });
}

function findMenuItems(stallId, ids) {
  return prisma.stallMenuItem.findMany({ where: { stallId, id: { in: ids } } });
}

function createMenuItem(data) {
  return prisma.stallMenuItem.create({ data });
}

function updateMenuItem(id, data) {
  return prisma.stallMenuItem.update({ where: { id }, data });
}

// ---------- Pre-orders ----------

// Reserves the items: lowers every quantity AND saves the pre-order together.
// If any item has too little stock we throw, and the transaction undoes the
// quantities already lowered. The "where quantityAvailable >= qty" check
// happens inside the database update, so two students can never take the
// last portion at the same time.
function createPreOrder({ stallId, studentId, pickupCode, totalAmount, items }) {
  return prisma.$transaction(async (tx) => {
    for (const item of items) {
      const taken = await tx.stallMenuItem.updateMany({
        where: {
          id: item.menuItemId,
          stallId,
          isActive: true,
          quantityAvailable: { gte: item.quantity },
        },
        data: { quantityAvailable: { decrement: item.quantity } },
      });

      if (taken.count === 0) {
        throw new Error("OUT_OF_STOCK:" + item.name);
      }
    }

    return tx.stallPreOrder.create({
      data: {
        stallId,
        studentId,
        pickupCode,
        totalAmount,
        items: { create: items },
      },
      include: { items: true },
    });
  });
}

function findPreOrder(id) {
  return prisma.stallPreOrder.findUnique({ where: { id }, include: { items: true } });
}

function findPreOrderByCode(stallId, pickupCode) {
  return prisma.stallPreOrder.findFirst({
    where: { stallId, pickupCode },
    include: { items: true },
  });
}

function listPreOrdersForStudent(studentId) {
  return prisma.stallPreOrder.findMany({
    where: { studentId },
    include: { items: true },
    orderBy: { createdAt: "desc" },
  });
}

function listPreOrdersForStall(stallId, status) {
  return prisma.stallPreOrder.findMany({
    where: { stallId, ...(status ? { status } : {}) },
    include: { items: true },
    orderBy: { createdAt: "asc" },
  });
}

// Cancelling puts the quantities back on the menu.
function cancelPreOrder(preOrder) {
  return prisma.$transaction(async (tx) => {
    const changed = await tx.stallPreOrder.updateMany({
      where: { id: preOrder.id, status: "RESERVED" },
      data: { status: "CANCELLED" },
    });
    if (changed.count === 0) {
      throw new Error("ORDER_CHANGED");
    }

    for (const item of preOrder.items) {
      await tx.stallMenuItem.update({
        where: { id: item.menuItemId },
        data: { quantityAvailable: { increment: item.quantity } },
      });
    }
  });
}

// The rep confirmed the code: mark it collected and record the money in your
// groupmate's StallSale table, so their leaderboard counts it automatically.
function collectPreOrder(preOrder, repId) {
  return prisma.$transaction(async (tx) => {
    const changed = await tx.stallPreOrder.updateMany({
      where: { id: preOrder.id, status: "RESERVED" },
      data: { status: "COLLECTED", collectedAt: new Date() },
    });
    if (changed.count === 0) {
      throw new Error("ORDER_CHANGED");
    }

    for (const item of preOrder.items) {
      await tx.stallSale.create({
        data: {
          stallId: preOrder.stallId,
          itemName: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          totalAmount: Math.round(item.unitPrice * item.quantity * 100) / 100,
          recordedBy: repId,
        },
      });
    }
  });
}

module.exports = {
  findStall,
  listActiveStalls,
  listStallsOfRep,
  findSetting,
  saveSetting,
  listMenu,
  findMenuItem,
  findMenuItems,
  createMenuItem,
  updateMenuItem,
  createPreOrder,
  findPreOrder,
  findPreOrderByCode,
  listPreOrdersForStudent,
  listPreOrdersForStall,
  cancelPreOrder,
  collectPreOrder,
};
