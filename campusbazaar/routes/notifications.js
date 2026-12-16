const express = require("express");
const prisma = require("../db");

const router = express.Router();

function requireLogin(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  next();
}

// List the logged-in user's notifications, newest first.
router.get("/", requireLogin, async (req, res) => {
  try {
    const userId = req.session.user.id;
    const unreadOnly = req.query.unreadOnly === "true";
    const category = String(req.query.category || "").trim().toUpperCase();

    const where = { userId };
    if (unreadOnly) {
      where.read = false;
    }
    if (category) {
      where.category = category;
    }

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.notification.count({
        where: { userId, read: false },
      }),
    ]);

    res.json({ notifications, unreadCount });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load your notifications." });
  }
});

// Lightweight count for the topbar bell on every page.
router.get("/unread-count", requireLogin, async (req, res) => {
  try {
    const unreadCount = await prisma.notification.count({
      where: { userId: req.session.user.id, read: false },
    });

    res.json({ unreadCount });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load unread notification count." });
  }
});

// Mark all of the logged-in user's notifications as read.
router.patch("/read-all", requireLogin, async (req, res) => {
  try {
    const result = await prisma.notification.updateMany({
      where: { userId: req.session.user.id, read: false },
      data: { read: true },
    });

    res.json({ updated: result.count });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not mark notifications as read." });
  }
});

// Mark one notification as read. Another user's notification returns 403.
router.patch("/:id/read", requireLogin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid notification ID." });
    }

    const existing = await prisma.notification.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Notification not found." });
    }

    if (existing.userId !== req.session.user.id) {
      return res
        .status(403)
        .json({ error: "You cannot modify another user's notifications." });
    }

    const notification = await prisma.notification.update({
      where: { id },
      data: { read: true },
    });

    res.json({ notification });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update the notification." });
  }
});

module.exports = router;
