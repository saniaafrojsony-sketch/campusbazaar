const express = require("express");
const prisma = require("../db");
const { refreshSellerTrust } = require("../trust");

const router = express.Router();

function roundMoney(v) {
  return Math.round(Number(v) * 100) / 100;
}

function requireAuth(req, res, next) {
  if (!req.session?.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  next();
}

// Calculate live overdue days, late fee deduction, and remaining refundable deposit
function computeRentalSettlement(rental, now = new Date()) {
  if (!rental.dueDate || rental.status === "AVAILABLE") {
    return {
      lateDays: 0,
      lateFeeDeducted: 0,
      depositRefunded: rental.depositAmount,
      isDueSoon: false,
    };
  }

  const endRef = rental.returnedAt ? new Date(rental.returnedAt) : now;
  const due = new Date(rental.dueDate);
  const msDiff = endRef.getTime() - due.getTime();
  const lateDays = msDiff > 0 ? Math.ceil(msDiff / (1000 * 60 * 60 * 24)) : 0;

  const rawLateFee = roundMoney(lateDays * rental.lateFeePerDay);
  const lateFeeDeducted = Math.min(rental.depositAmount, rawLateFee);
  const depositRefunded = roundMoney(Math.max(0, rental.depositAmount - lateFeeDeducted));

  const hoursUntilDue = (due.getTime() - now.getTime()) / (1000 * 60 * 60);
  const isDueSoon = rental.status === "ACTIVE" && hoursUntilDue > 0 && hoursUntilDue <= 48;

  return { lateDays, lateFeeDeducted, depositRefunded, isDueSoon };
}

// 1. Owner lists a book for rent for a fixed period with a refundable deposit
router.post("/", requireAuth, async (req, res) => {
  try {
    const bookTitle = String(req.body.bookTitle || "").trim();
    const courseCode = String(req.body.courseCode || "").trim().toUpperCase() || null;
    const rentalDays = Number(req.body.rentalDays);
    const rentalFee = Number(req.body.rentalFee || 0);
    const depositAmount = Number(req.body.depositAmount);

    if (bookTitle.length < 2) {
      return res.status(400).json({ error: "Book title is required." });
    }
    if (!Number.isInteger(rentalDays) || rentalDays < 1 || rentalDays > 180) {
      return res.status(400).json({ error: "Rental period must be between 1 and 180 days." });
    }
    if (!Number.isFinite(depositAmount) || depositAmount <= 0) {
      return res.status(400).json({ error: "Refundable deposit must be greater than 0 BDT." });
    }

    const settings = await prisma.platformSetting.findUnique({ where: { id: 1 } });
    const lateFeePerDay = settings?.lateFeePerDay ?? 15;

    const rental = await prisma.bookRental.create({
      data: {
        bookTitle,
        courseCode,
        ownerId: req.session.user.id,
        rentalDays,
        rentalFee: roundMoney(rentalFee),
        depositAmount: roundMoney(depositAmount),
        lateFeePerDay,
        status: "AVAILABLE",
      },
    });

    res.status(201).json({ rental });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not create book rental offer." });
  }
});

// 2. Renter rents a book, pays deposit, and system records due date
router.post("/:id/rent", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const rental = await prisma.bookRental.findUnique({ where: { id } });

    if (!rental || rental.status !== "AVAILABLE") {
      return res.status(400).json({ error: "This book is not available for rent." });
    }
    if (rental.ownerId === req.session.user.id) {
      return res.status(400).json({ error: "You cannot rent your own book." });
    }

    const rentedAt = new Date();
    const dueDate = new Date(rentedAt.getTime() + rental.rentalDays * 24 * 60 * 60 * 1000);

    const updated = await prisma.bookRental.update({
      where: { id },
      data: {
        renterId: req.session.user.id,
        rentedAt,
        dueDate,
        status: "ACTIVE",
      },
    });

    res.json({ rental: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not complete rental booking." });
  }
});

// 3. Trigger due-date reminders for rentals due within 48 hours
router.post("/send-reminders", requireAuth, async (_req, res) => {
  try {
    const now = new Date();
    const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);

    const dueSoon = await prisma.bookRental.findMany({
      where: {
        status: "ACTIVE",
        reminderSent: false,
        dueDate: { lte: in48Hours },
      },
      include: { renter: { select: { name: true, email: true } } },
    });

    for (const r of dueSoon) {
      await prisma.bookRental.update({
        where: { id: r.id },
        data: { reminderSent: true },
      });
    }

    res.json({
      remindersSent: dueSoon.length,
      notifiedRenters: dueSoon.map((r) => ({
        rentalId: r.id,
        bookTitle: r.bookTitle,
        renter: r.renter?.email,
        dueDate: r.dueDate,
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not send due-date reminders." });
  }
});

// 4. Owner confirms return -> deducts per-day late fee from deposit & refunds remaining balance
router.patch("/:id/confirm-return", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const rental = await prisma.bookRental.findUnique({ where: { id } });

    if (!rental || rental.status !== "ACTIVE") {
      return res.status(400).json({ error: "Active rental not found." });
    }
    if (rental.ownerId !== req.session.user.id && req.session.user.role !== "ADMIN") {
      return res.status(403).json({ error: "Only the book owner can confirm return." });
    }

    const returnedAt = new Date();
    const { lateDays, lateFeeDeducted, depositRefunded } = computeRentalSettlement(rental, returnedAt);

    const updated = await prisma.bookRental.update({
      where: { id },
      data: {
        returnedAt,
        lateDays,
        lateFeeDeducted,
        depositRefunded,
        status: "RETURNED",
      },
    });

    await refreshSellerTrust(rental.ownerId);
    res.json({ rental: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not confirm book return." });
  }
});

// List all rental offers & active/returned tracking records
router.get("/", async (_req, res) => {
  try {
    const rentals = await prisma.bookRental.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        owner: {
          select: {
            id: true,
            name: true,
            trustScore: true,
            averageRating: true,
            ratingCount: true,
          },
        },
        renter: { select: { id: true, name: true, email: true } },
      },
    });

    const ratings = rentals.length
      ? await prisma.rating.findMany({
          where: {
            orderType: "RENTAL",
            orderId: { in: rentals.map((r) => r.id) },
          },
        })
      : [];
    const ratingByRental = new Map(
      ratings.map((rating) => [rating.orderId, rating]),
    );

    const enriched = rentals.map((r) => ({
      ...r,
      rating: ratingByRental.get(r.id) || null,
      liveSettlement: computeRentalSettlement(r),
    }));

    res.json({ rentals: enriched });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not load book rentals." });
  }
});

module.exports = router;