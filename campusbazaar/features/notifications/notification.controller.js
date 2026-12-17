const service = require("./notification.service");
const { sendError } = require("../shared/respond");

// GET /api/notifications
async function list(req, res) {
  try {
    const notifications = await service.list(req.session.user.id);
    res.json({ notifications });
  } catch (error) {
    sendError(res, error, "Could not load notifications.");
  }
}

// GET /api/notifications/unread-count
async function unreadCount(req, res) {
  try {
    const count = await service.unreadCount(req.session.user.id);
    res.json({ count });
  } catch (error) {
    sendError(res, error, "Could not count notifications.");
  }
}

// PATCH /api/notifications/:id/read
async function markRead(req, res) {
  try {
    await service.markRead(Number(req.params.id), req.session.user.id);
    res.json({ ok: true });
  } catch (error) {
    sendError(res, error, "Could not update the notification.");
  }
}

// PATCH /api/notifications/read-all
async function markAll(req, res) {
  try {
    await service.markAll(req.session.user.id);
    res.json({ ok: true });
  } catch (error) {
    sendError(res, error, "Could not update notifications.");
  }
}

module.exports = { list, unreadCount, markRead, markAll };
