const express = require("express");
const crypto = require("crypto");
const prisma = require("../db");
const { notify } = require("../lib/notify");
const { matchesWishlistItem } = require("../lib/wishlist");

const router = express.Router();

function roundMoney(value) {
  return Math.round(Number(value) * 100) / 100;
}

function makeHandoverCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function requireLogin(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  next();
}

// ---------- Wishlist API ----------

// Return the student's wishlist entries, each with its current OPEN book matches.
router.get("/wishlist", requireLogin, async (req, res) => {
  try {
    const userId = req.session.user.id;

    const [items, openBooks] = await Promise.all([
      prisma.wishlistItem.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
      }),
      prisma.bookListing.findMany({
        where: { status: "OPEN" },
        orderBy: { createdAt: "desc" },
        include: { seller: { select: { id: true, name: true } } },
      }),
    ]);

    const enriched = items.map((item) => ({
      ...item,
      matches: openBooks
        .filter((book) => matchesWishlistItem(item, book))
        .map((book) => ({
          id: book.id,
          title: book.title,
          courseCode: book.courseCode,
          condition: book.condition,
          currentPrice: book.currentPrice,
          pickupPoint: book.pickupPoint,
          status: book.status,
          seller: book.seller,
        })),
    }));

    res.json({ items: enriched });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load your wishlist." });
  }
});

// Save a wishlist rule (requires at least a keyword, courseCode, or maxPrice).
router.post("/wishlist", requireLogin, async (req, res) => {
  try {
    const keyword = String(req.body.keyword || "").trim();
    const courseCode = String(req.body.courseCode || "").trim().toUpperCase();
    const hasMaxPrice =
      req.body.maxPrice !== "" &&
      req.body.maxPrice !== null &&
      req.body.maxPrice !== undefined;
    const maxPrice = hasMaxPrice ? Number(req.body.maxPrice) : null;

    if (!keyword && !courseCode && maxPrice === null) {
      return res.status(400).json({
        error: "Enter at least a keyword, a course code or a max price.",
      });
    }

    if (keyword.length > 80) {
      return res
        .status(400)
        .json({ error: "Keyword must be 80 characters or fewer." });
    }

    if (courseCode && !/^[A-Z0-9 -]{2,20}$/.test(courseCode)) {
      return res.status(400).json({
        error: "Course code can only use letters, numbers, spaces and hyphens.",
      });
    }

    if (
      maxPrice !== null &&
      (!Number.isFinite(maxPrice) || maxPrice < 1 || maxPrice > 100000)
    ) {
      return res
        .status(400)
        .json({ error: "Max price must be between 1 and 100000 BDT." });
    }

    const item = await prisma.wishlistItem.create({
      data: {
        userId: req.session.user.id,
        keyword,
        courseCode: courseCode || null,
        maxPrice: maxPrice !== null ? roundMoney(maxPrice) : null,
      },
    });

    res.status(201).json({ item });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not save wishlist item." });
  }
});

// Remove one of the logged-in user's wishlist entries.
router.delete("/wishlist/:id", requireLogin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid wishlist ID." });
    }

    const item = await prisma.wishlistItem.findUnique({ where: { id } });
    if (!item) {
      return res.status(404).json({ error: "Wishlist entry not found." });
    }

    if (item.userId !== req.session.user.id) {
      return res
        .status(403)
        .json({ error: "You can only remove your own wishlist entries." });
    }

    await prisma.wishlistItem.delete({ where: { id } });
    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not remove wishlist entry." });
  }
});

// ---------- Atomic Book Reservation ----------

// First buyer to confirm locks the listing as RESERVED and gets a 6-digit code.
router.post("/books/:id/reserve", requireLogin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid book listing ID." });
    }

    const buyerId = req.session.user.id;

    const listing = await prisma.bookListing.findUnique({
      where: { id },
      include: { seller: { select: { id: true, name: true } } },
    });

    if (!listing) {
      return res.status(404).json({ error: "Book listing not found." });
    }

    if (listing.sellerId === buyerId) {
      return res
        .status(400)
        .json({ error: "You cannot reserve your own listing." });
    }

    if (listing.status !== "OPEN") {
      return res
        .status(409)
        .json({ error: "This listing is already reserved or closed." });
    }

    const buyer = await prisma.user.findUnique({ where: { id: buyerId } });
    if (buyer && buyer.blockedUntil && buyer.blockedUntil > new Date()) {
      return res.status(403).json({
        error:
          "Your account is blocked from ordering until " +
          new Date(buyer.blockedUntil).toLocaleString() +
          ".",
      });
    }

    const handoverCode = makeHandoverCode();

    // Atomic conditional update: only succeeds if status is STILL "OPEN".
    const updated = await prisma.bookListing.updateMany({
      where: { id, status: "OPEN" },
      data: {
        status: "RESERVED",
        reservedById: buyerId,
        handoverCode,
        nextPriceDropAt: null,
      },
    });

    if (updated.count === 0) {
      return res
        .status(409)
        .json({ error: "Another buyer reserved this listing first." });
    }

    // If the Payment model is active (Feature 3), create a PENDING payment task
    // between buyer (payer) and seller (earner) automatically.
    let payment = null;
    if (typeof prisma.payment?.create === "function") {
      try {
        const settings = await prisma.platformSetting.findUnique({
          where: { id: 1 },
        });
        const feeRate = Number(settings?.platformFeePercent ?? 5);
        const amount = roundMoney(listing.currentPrice);
        const platformFee = roundMoney((amount * feeRate) / 100);
        const netAmount = roundMoney(amount - platformFee);

        payment = await prisma.payment.create({
          data: {
            payerId: buyerId,
            earnerId: listing.sellerId,
            taskType: "BOOK_PURCHASE",
            taskLabel: `Book: ${listing.title}`,
            referenceId: listing.id,
            amount,
            platformFee,
            netAmount,
            feeRateSnapshot: feeRate,
            method: "BKASH",
            status: "PENDING",
          },
        });
      } catch (paymentErr) {
        console.error("Optional auto-payment creation skipped:", paymentErr);
      }
    }

    await notify({
      userId: listing.sellerId,
      category: "BOOK_RESERVED",
      title: `Book reserved: ${listing.title}`,
      message: `${req.session.user.name} reserved "${listing.title}" at ${listing.currentPrice} BDT.`,
      dedupeKey: `book-reserved-seller:${listing.id}:${buyerId}`,
      emailQueued: true,
    });

    await notify({
      userId: buyerId,
      category: "BOOK_RESERVED",
      title: `Reserved: ${listing.title}`,
      message: `You reserved "${listing.title}" (${listing.currentPrice} BDT). Handover code: ${handoverCode}.`,
      dedupeKey: `book-reserved-buyer:${listing.id}:${buyerId}`,
      emailQueued: true,
    });

    res.json({
      reserved: true,
      bookId: listing.id,
      handoverCode,
      currentPrice: listing.currentPrice,
      paymentId: payment ? payment.id : null,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not reserve the listing." });
  }
});

// ---------- Campus Need Board ----------

router.get("/needs", async (_req, res) => {
  try {
    const needs = await prisma.needRequest.findMany({
      where: { status: "OPEN" },
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, name: true } },
        replies: {
          orderBy: { createdAt: "asc" },
          include: { responder: { select: { id: true, name: true } } },
        },
      },
    });

    res.json({ needs });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load Campus Need Board." });
  }
});

router.post("/needs", requireLogin, async (req, res) => {
  try {
    const title = String(req.body.title || "").trim();
    const courseCode = String(req.body.courseCode || "").trim().toUpperCase();
    const description = String(req.body.description || "").trim();
    const hasBudget =
      req.body.maxBudget !== "" &&
      req.body.maxBudget !== null &&
      req.body.maxBudget !== undefined;
    const maxBudget = hasBudget ? Number(req.body.maxBudget) : null;

    if (title.length < 2 || title.length > 100) {
      return res
        .status(400)
        .json({ error: "Title must be 2 to 100 characters." });
    }

    if (courseCode && !/^[A-Z0-9 -]{2,20}$/.test(courseCode)) {
      return res.status(400).json({
        error: "Course code can only use letters, numbers, spaces and hyphens.",
      });
    }

    if (description.length < 5 || description.length > 400) {
      return res
        .status(400)
        .json({ error: "Details must be 5 to 400 characters." });
    }

    if (
      maxBudget !== null &&
      (!Number.isFinite(maxBudget) || maxBudget < 1 || maxBudget > 100000)
    ) {
      return res
        .status(400)
        .json({ error: "Max budget must be between 1 and 100000 BDT." });
    }

    const need = await prisma.needRequest.create({
      data: {
        userId: req.session.user.id,
        title,
        courseCode: courseCode || null,
        maxBudget: maxBudget !== null ? roundMoney(maxBudget) : null,
        description,
      },
      include: {
        user: { select: { id: true, name: true } },
        replies: true,
      },
    });

    res.status(201).json({ need });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not post your request." });
  }
});

router.post("/needs/:id/replies", requireLogin, async (req, res) => {
  try {
    const needRequestId = Number(req.params.id);
    if (!Number.isInteger(needRequestId) || needRequestId <= 0) {
      return res.status(400).json({ error: "Invalid request ID." });
    }

    const message = String(req.body.message || "").trim();
    const hasPrice =
      req.body.offeredPrice !== "" &&
      req.body.offeredPrice !== null &&
      req.body.offeredPrice !== undefined;
    const offeredPrice = hasPrice ? Number(req.body.offeredPrice) : null;

    if (message.length < 2 || message.length > 300) {
      return res
        .status(400)
        .json({ error: "Reply message must be 2 to 300 characters." });
    }

    if (
      offeredPrice !== null &&
      (!Number.isFinite(offeredPrice) ||
        offeredPrice < 1 ||
        offeredPrice > 100000)
    ) {
      return res
        .status(400)
        .json({ error: "Offered price must be between 1 and 100000 BDT." });
    }

    const need = await prisma.needRequest.findUnique({
      where: { id: needRequestId },
    });
    if (!need || need.status !== "OPEN") {
      return res.status(404).json({ error: "Wanted request is not open." });
    }

    const reply = await prisma.needReply.create({
      data: {
        needRequestId,
        responderId: req.session.user.id,
        message,
        offeredPrice: offeredPrice !== null ? roundMoney(offeredPrice) : null,
      },
      include: { responder: { select: { id: true, name: true } } },
    });

    if (need.userId !== req.session.user.id) {
      await notify({
        userId: need.userId,
        category: "NEED_BOARD_REPLY",
        title: `Response on Need Board: ${need.title}`,
        message: `${req.session.user.name} replied: "${message}"`,
        dedupeKey: `need-reply:${reply.id}`,
        emailQueued: true,
      });
    }

    res.status(201).json({ reply });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not post reply." });
  }
});

router.patch("/needs/:id/close", requireLogin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid request ID." });
    }

    const need = await prisma.needRequest.findUnique({ where: { id } });
    if (!need) {
      return res.status(404).json({ error: "Request not found." });
    }
    if (
      need.userId !== req.session.user.id &&
      req.session.user.role !== "ADMIN"
    ) {
      return res
        .status(403)
        .json({ error: "Only the requester can close this post." });
    }

    const updated = await prisma.needRequest.update({
      where: { id },
      data: { status: "CLOSED" },
    });

    res.json({ need: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not close request." });
  }
});

module.exports = router;
