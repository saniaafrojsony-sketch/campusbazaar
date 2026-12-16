// Small helpers used by all four of my features.
//
// Why a separate file? server.js already has similar helpers (requireLogin,
// roundMoney, ...) but it does not export them, and we must not edit it.
// So these are small copies that live in my own folder.

const crypto = require("crypto");
const prisma = require("../../db");

// ---------- Errors ----------

// Throw this anywhere inside a route to stop and send a clean message:
//   throw new HttpError(404, "Order not found.");
// sendError() below turns it into a JSON reply.
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Use inside every route's catch block.
function sendError(res, error, fallbackMessage) {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message });
  }
  console.error(error);
  return res.status(500).json({ error: fallbackMessage });
}

// ---------- Login checks (same rules as server.js) ----------

function requireLogin(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  next();
}

function requireSeller(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  if (req.session.user.role !== "SELLER") {
    return res.status(403).json({ error: "Only sellers can do this." });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  if (req.session.user.role !== "ADMIN") {
    return res.status(403).json({ error: "Only the admin can do this." });
  }
  next();
}

// ---------- Tiny utilities ----------

function roundMoney(value) {
  return Math.round(Number(value) * 100) / 100;
}

// Express 5 leaves req.body undefined when nothing was sent.
function readBody(req) {
  return req.body || {};
}

// Turn "12" into 12. Returns null if it is not a positive whole number.
function toId(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

// ---------- Admin settings ----------

// Same defaults as server.js. Used only if the settings row is missing.
const DEFAULT_SETTINGS = {
  likeNewFactor: 0.75,
  goodFactor: 0.6,
  fairFactor: 0.4,
  platformFeePercent: 5,
  buyerNoShowLimit: 3,
  buyerBlockDays: 7,
};

// Reads the admin's PlatformSetting row (the one the admin page edits).
async function getSettings() {
  const row = await prisma.platformSetting.findUnique({ where: { id: 1 } });
  return { ...DEFAULT_SETTINGS, ...(row || {}) };
}

// ---------- Notifications ----------

// The project has no real email sender yet. The existing features save each
// "email" into the NotificationLog table, so I do the same. When the
// notification feature is finished, it can send these for real.
// A failure here must never break the main action, so errors are only logged.
async function sendNotice(userId, subject, body) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });
    if (!user) return;
    await prisma.notificationLog.create({
      data: { userId: user.id, emailTo: user.email, subject, body },
    });
  } catch (error) {
    console.error("Could not save notification:", error.message);
  }
}

async function sendNoticeToMany(userIds, subject, body) {
  const unique = [...new Set(userIds)];
  for (const userId of unique) {
    await sendNotice(userId, subject, body);
  }
}

// ---------- Food listing status ----------

// Same rule as server.js: a listing is OPEN until the seller closes it,
// the cutoff passes, or the quantity reaches zero.
function foodListingStatus(listing) {
  if (listing.status === "CLOSED") return "CLOSED";
  if (listing.quantityLeft <= 0) return "SOLD_OUT";
  if (new Date(listing.orderCutoff) <= new Date()) return "CLOSED";
  return "OPEN";
}

// ---------- 6-digit codes ----------

// Makes a 6-digit code that no food order, group order or stall pre-order
// is using, so a code can never point at two different orders.
async function makeUniqueCode() {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = String(crypto.randomInt(100000, 1000000));

    const [food, group, stall] = await Promise.all([
      prisma.foodOrder.findUnique({
        where: { handoverCode: code },
        select: { id: true },
      }),
      prisma.groupOrder.findUnique({
        where: { handoverCode: code },
        select: { id: true },
      }),
      prisma.stallPreorder.findUnique({
        where: { pickupCode: code },
        select: { id: true },
      }),
    ]);

    if (!food && !group && !stall) return code;
  }
  throw new Error("Could not make a unique code.");
}

// ---------- Blocked students ----------

// A student who missed too many pickups cannot order for a while.
// Returns a message to show, or null when the student is free to order.
async function blockedMessage(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (user && user.blockedUntil && user.blockedUntil > new Date()) {
    return (
      "Your account is blocked from ordering until " +
      new Date(user.blockedUntil).toLocaleString() +
      "."
    );
  }
  return null;
}

module.exports = {
  HttpError,
  sendError,
  requireLogin,
  requireSeller,
  requireAdmin,
  roundMoney,
  readBody,
  toId,
  getSettings,
  sendNotice,
  sendNoticeToMany,
  foodListingStatus,
  makeUniqueCode,
  blockedMessage,
};
