// FEATURE 1: Course-linked book and item listings
// Mounted at /api/course-items  (see features/index.js)
//
// Creating and editing a listing already works in server.js
// (POST /api/seller/books). This file adds the missing parts:
//   - suggested price preview for the sell form
//   - browse by course code, one listing with its price history
//   - the seller's price-change notifications
//   - an admin button to run the weekly price drop right now

const express = require("express");
const prisma = require("../../db");
const {
  requireLogin,
  requireAdmin,
  getSettings,
  toId,
  sendError,
} = require("../shared/helpers");
const {
  conditionFactor,
  calculateSuggestedPrice,
} = require("./priceLogic");
const { applyDueDrops, runPriceDropJob, NOTICE_SUBJECT_PREFIX } = require("./priceDropJob");

const router = express.Router();

const CONDITIONS = ["LIKE_NEW", "GOOD", "FAIR"];

// The shape of a listing sent to the browser.
function publicItem(book) {
  return {
    id: book.id,
    title: book.title,
    photoUrl: book.photoUrl,
    itemType: book.itemType,
    courseCode: book.courseCode,
    condition: book.condition,
    originalPrice: book.originalPrice,
    suggestedPrice: book.suggestedPrice,
    askingPrice: book.askingPrice,
    currentPrice: book.currentPrice,
    floorPrice: book.floorPrice,
    weeklyDropPercent: book.weeklyDropPercent,
    nextPriceDropAt: book.nextPriceDropAt,
    atFloorPrice: book.currentPrice <= book.floorPrice,
    status: book.status,
    createdAt: book.createdAt,
    seller: book.seller ? { name: book.seller.name } : undefined,
  };
}

// Suggested price preview, so the sell form can show it before posting.
// GET /api/course-items/suggested-price?originalPrice=1000&condition=GOOD
router.get("/suggested-price", async (req, res) => {
  try {
    const originalPrice = Number(req.query.originalPrice);
    const condition = String(req.query.condition || "").toUpperCase();

    if (!Number.isFinite(originalPrice) || originalPrice < 1 || originalPrice > 100000) {
      return res.status(400).json({ error: "Original price must be between 1 and 100000 BDT." });
    }
    if (!CONDITIONS.includes(condition)) {
      return res.status(400).json({ error: "Condition must be LIKE_NEW, GOOD or FAIR." });
    }

    const settings = await getSettings();

    res.json({
      originalPrice,
      condition,
      conditionFactor: conditionFactor(condition, settings),
      suggestedPrice: calculateSuggestedPrice(originalPrice, condition, settings),
    });
  } catch (error) {
    sendError(res, error, "Could not work out the suggested price.");
  }
});

// All open listings for one course, cheapest first.
// GET /api/course-items/course/CSE471?condition=GOOD
router.get("/course/:courseCode", async (req, res) => {
  try {
    const courseCode = String(req.params.courseCode || "").trim().toUpperCase();
    if (!courseCode) {
      return res.status(400).json({ error: "Please give a course code." });
    }

    const where = { status: "OPEN", courseCode };

    const condition = String(req.query.condition || "").toUpperCase();
    if (CONDITIONS.includes(condition)) {
      where.condition = condition;
    }

    const books = await prisma.bookListing.findMany({
      where,
      orderBy: { currentPrice: "asc" },
      include: { seller: { select: { name: true } } },
    });

    // Make sure any weekly drop that is due has been applied before showing.
    const fresh = await Promise.all(books.map((book) => applyDueDrops(book)));

    res.json({ courseCode, count: fresh.length, items: fresh.map(publicItem) });
  } catch (error) {
    sendError(res, error, "Could not load the course listings.");
  }
});

// The logged-in seller's price-change notifications, newest first.
// GET /api/course-items/my/price-notifications
router.get("/my/price-notifications", requireLogin, async (req, res) => {
  try {
    const notifications = await prisma.notificationLog.findMany({
      where: {
        userId: req.session.user.id,
        subject: { startsWith: NOTICE_SUBJECT_PREFIX },
      },
      orderBy: { sentAt: "desc" },
      take: 50,
    });

    res.json({ notifications });
  } catch (error) {
    sendError(res, error, "Could not load your notifications.");
  }
});

// Admin: run the weekly price drop right now instead of waiting for the timer.
// POST /api/course-items/run-price-drops
router.post("/run-price-drops", requireAdmin, async (_req, res) => {
  try {
    res.json({ result: await runPriceDropJob() });
  } catch (error) {
    sendError(res, error, "Could not run the price drop.");
  }
});

// One listing with its full price history.
// GET /api/course-items/12
// (keep this LAST: "/:id" would swallow the paths above otherwise)
router.get("/:id", async (req, res) => {
  try {
    const id = toId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid listing id." });
    }

    const lean = await prisma.bookListing.findUnique({ where: { id } });
    if (!lean) {
      return res.status(404).json({ error: "Listing not found." });
    }

    await applyDueDrops(lean);

    const book = await prisma.bookListing.findUnique({
      where: { id },
      include: {
        seller: { select: { name: true } },
        priceChanges: { orderBy: { changedAt: "desc" } },
      },
    });

    res.json({
      item: {
        ...publicItem(book),
        priceHistory: book.priceChanges.map((change) => ({
          oldPrice: change.oldPrice,
          newPrice: change.newPrice,
          changedAt: change.changedAt,
        })),
      },
    });
  } catch (error) {
    sendError(res, error, "Could not load the listing.");
  }
});

module.exports = router;
