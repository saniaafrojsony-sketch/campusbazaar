const prisma = require("../db");

// Save one notification for a user. Duplicate (userId + dedupeKey) events are
// ignored silently, and errors never bubble out to break caller flows.
async function notify({
  userId,
  category,
  title,
  message,
  dedupeKey,
  emailQueued = false,
}) {
  try {
    const uid = Number(userId);
    if (!Number.isInteger(uid) || uid <= 0) return null;

    const cleanCategory = String(category || "GENERAL").trim().toUpperCase();
    const cleanTitle = String(title || "").trim();
    const cleanMessage = String(message || "").trim();
    const cleanKey = String(
      dedupeKey || `${cleanCategory}:${Date.now()}:${Math.random()}`
    ).trim();

    if (!cleanTitle || !cleanMessage) return null;

    return await prisma.notification.create({
      data: {
        userId: uid,
        category: cleanCategory,
        title: cleanTitle,
        message: cleanMessage,
        dedupeKey: cleanKey,
        emailQueued: Boolean(emailQueued),
      },
    });
  } catch (error) {
    // P2002 means this user already received an alert for the same dedupeKey.
    if (error && error.code === "P2002") {
      return null;
    }
    console.error("notify() failed:", error);
    return null;
  }
}

// Send the same notification to every admin account (e.g. payment authorizer queue).
async function notifyAdmins({
  category,
  title,
  message,
  dedupeKey,
  emailQueued = false,
}) {
  try {
    const admins = await prisma.user.findMany({
      where: { role: "ADMIN" },
      select: { id: true },
    });

    await Promise.all(
      admins.map((admin) =>
        notify({
          userId: admin.id,
          category,
          title,
          message,
          dedupeKey,
          emailQueued,
        })
      )
    );
  } catch (error) {
    console.error("notifyAdmins() failed:", error);
  }
}

module.exports = { notify, notifyAdmins };
