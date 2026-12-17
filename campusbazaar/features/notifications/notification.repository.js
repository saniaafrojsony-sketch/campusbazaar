const prisma = require("../../db");

function listForUser(userId) {
  return prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

function countUnread(userId) {
  return prisma.notification.count({ where: { userId, isRead: false } });
}

// updateMany with userId in the filter = a user can only touch their own.
function markOneRead(id, userId) {
  return prisma.notification.updateMany({
    where: { id, userId },
    data: { isRead: true },
  });
}

function markAllRead(userId) {
  return prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
}

module.exports = { listForUser, countUnread, markOneRead, markAllRead };
