const AppError = require("../shared/AppError");
const repo = require("./notification.repository");

function list(userId) {
  return repo.listForUser(userId);
}

async function unreadCount(userId) {
  return repo.countUnread(userId);
}

async function markRead(id, userId) {
  const result = await repo.markOneRead(id, userId);
  if (result.count === 0) {
    throw new AppError(404, "Notification not found.");
  }
}

function markAll(userId) {
  return repo.markAllRead(userId);
}

module.exports = { list, unreadCount, markRead, markAll };
