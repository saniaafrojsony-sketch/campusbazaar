const express = require("express");
const controller = require("./notification.controller");
const { requireLogin } = require("../shared/middleware");

const router = express.Router();

router.get("/notifications", requireLogin, controller.list);
router.get("/notifications/unread-count", requireLogin, controller.unreadCount);
router.patch("/notifications/read-all", requireLogin, controller.markAll);
router.patch("/notifications/:id/read", requireLogin, controller.markRead);

module.exports = router;
