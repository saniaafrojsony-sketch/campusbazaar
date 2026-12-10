const express = require("express");
const prisma = require("../db");

const router = express.Router();

// ---------- Helpers ----------
function roundMoney(val) {
  return Math.round(Number(val) * 100) / 100;
}

async function getF1Settings() {
  const row = await prisma.platformSetting.findUnique({ where: { id: 1 } });
  return {
    platformFeePercent: row?.platformFeePercent ?? 5.0,
    sellerReportLimit: row?.sellerReportLimit ?? 3,
    buyerNoShowLimit: row?.buyerNoShowLimit ?? 3,
    buyerBlockDays: row?.buyerBlockDays ?? 7,
  };
}

function requireAuth(req, res, next) {
  if (!req.session?.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session?.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  if (req.session.user.role !== "ADMIN") {
    return res.status(403).json({ error: "Admin access required." });
  }
  next();
}

// Simulated Gmail/Email Notification Dispatcher (persists audit log)
async function sendAccountEmail({ userId, emailTo, subject, body }) {
  return prisma.notificationLog.create({
    data: {
      userId,
      emailTo,
      subject,
      body,
    },
  });
}

// Middleware helper for other modules to check if a user is blocked/suspended
async function checkUserOrderEligibility(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { allowed: false, reason: "User not found." };
  if (user.isSuspended) {
    return {
      allowed: false,
      reason: user.suspendedReason || "Account suspended pending admin review.",
    };
  }
  if (user.blockedUntil && new Date(user.blockedUntil) > new Date()) {
    return {
      allowed: false,
      reason: `Ordering blocked until ${new Date(user.blockedUntil).toLocaleString()} due to missed pickups.`,
    };
  }
  return { allowed: true };
}

// ============================================================================
// FEATURE 1: LIVE STALL SALES, LEADERBOARD & PAYOUT REPORTS
// ============================================================================

// Create or register a stall (Admin or Club Rep)
router.post("/fairs/stalls", requireAuth, async (req, res) => {
  try {
    const fairName = String(req.body.fairName || "Campus Club Fair").trim();
    const clubName = String(req.body.clubName || "").trim();
    const stallCode = String(req.body.stallCode || "").trim().toUpperCase();
    const repId = Number(req.body.repId || req.session.user.id);

    if (!clubName || !stallCode) {
      return res.status(400).json({ error: "Club name and stall code are required." });
    }

    const stall = await prisma.fairStall.create({
      data: { fairName, clubName, stallCode, repId, status: "ACTIVE" },
    });

    res.status(201).json({ stall });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({ error: "Stall code already exists." });
    }
    console.error(error);
    res.status(500).json({ error: "Could not create fair stall." });
  }
});

// Record a live sale at a stall (Club Representative or Admin)
router.post("/fairs/stalls/:stallId/sales", requireAuth, async (req, res) => {
  try {
    const stallId = Number(req.params.stallId);
    const itemName = String(req.body.itemName || "").trim();
    const quantity = Number(req.body.quantity || 1);
    const unitPrice = Number(req.body.unitPrice);

    const stall = await prisma.fairStall.findUnique({ where: { id: stallId } });
    if (!stall) {
      return res.status(404).json({ error: "Stall not found." });
    }
    if (req.session.user.role !== "ADMIN" && stall.repId !== req.session.user.id) {
      return res.status(403).json({ error: "Only the assigned club representative can record sales." });
    }
    if (!itemName || itemName.length < 2) {
      return res.status(400).json({ error: "Item name is required." });
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 500) {
      return res.status(400).json({ error: "Quantity must be between 1 and 500." });
    }
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      return res.status(400).json({ error: "Unit price must be greater than 0 BDT." });
    }

    const totalAmount = roundMoney(quantity * unitPrice);

    const sale = await prisma.stallSale.create({
      data: {
        stallId,
        itemName,
        quantity,
        unitPrice: roundMoney(unitPrice),
        totalAmount,
        recordedBy: req.session.user.id,
      },
    });

    res.status(201).json({ sale });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not record stall sale." });
  }
});

// Live Leaderboard & Per-Club Payout Report
router.get("/fairs/leaderboard", async (_req, res) => {
  try {
    const settings = await getF1Settings();
    const feeRate = Number(settings.platformFeePercent) / 100;

    const stalls = await prisma.fairStall.findMany({
      include: {
        rep: { select: { id: true, name: true, email: true } },
        sales: { orderBy: { recordedAt: "desc" } },
      },
    });

    const leaderboard = stalls
      .map((stall) => {
        const grossSales = roundMoney(
          stall.sales.reduce((sum, s) => sum + s.totalAmount, 0)
        );
        const totalUnitsSold = stall.sales.reduce((sum, s) => sum + s.quantity, 0);
        const platformFee = roundMoney(grossSales * feeRate);
        const netPayout = roundMoney(grossSales - platformFee);

        return {
          stallId: stall.id,
          fairName: stall.fairName,
          stallCode: stall.stallCode,
          clubName: stall.clubName,
          representative: stall.rep.name,
          status: stall.status,
          transactionsCount: stall.sales.length,
          totalUnitsSold,
          grossSales,
          feePercent: settings.platformFeePercent,
          platformFee,
          netPayout,
          recentSales: stall.sales.slice(0, 5),
        };
      })
      .sort((a, b) => b.grossSales - a.grossSales)
      .map((entry, idx) => ({ rank: idx + 1, ...entry }));

    const summary = {
      totalStalls: leaderboard.length,
      totalGrossRevenue: roundMoney(leaderboard.reduce((s, r) => s + r.grossSales, 0)),
      totalPlatformFees: roundMoney(leaderboard.reduce((s, r) => s + r.platformFee, 0)),
      totalNetPayouts: roundMoney(leaderboard.reduce((s, r) => s + r.netPayout, 0)),
      feePercent: settings.platformFeePercent,
    };

    res.json({ leaderboard, summary });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load live stall leaderboard." });
  }
});

// Detailed Payout Report for a Single Club Stall
router.get("/fairs/stalls/:stallId/payout-report", requireAuth, async (req, res) => {
  try {
    const stallId = Number(req.params.stallId);
    const settings = await getF1Settings();
    const feeRate = Number(settings.platformFeePercent) / 100;

    const stall = await prisma.fairStall.findUnique({
      where: { id: stallId },
      include: {
        rep: { select: { name: true, email: true } },
        sales: { orderBy: { recordedAt: "asc" } },
      },
    });

    if (!stall) {
      return res.status(404).json({ error: "Stall not found." });
    }

    const grossSales = roundMoney(stall.sales.reduce((sum, s) => sum + s.totalAmount, 0));
    const platformFee = roundMoney(grossSales * feeRate);
    const netAmount = roundMoney(grossSales - platformFee);

    res.json({
      report: {
        generatedAt: new Date().toISOString(),
        fairName: stall.fairName,
        clubName: stall.clubName,
        stallCode: stall.stallCode,
        representative: stall.rep,
        grossSales,
        platformFeePercent: settings.platformFeePercent,
        platformFee,
        netAmount,
        itemizedSales: stall.sales,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not generate payout report." });
  }
});

// ============================================================================
// FEATURE 2: REPORTS, DISPUTE HANDLING & AUTO-BLOCKING
// ============================================================================

const VALID_REASONS = ["SPOILED_FOOD", "WRONG_ITEM", "DAMAGED_BOOK", "OTHER"];
const VALID_DECISIONS = ["UPHELD_REFUND", "UPHELD_WARN", "REJECTED"];

// Student files a report within 24 hours of pickup
router.post("/disputes/reports", requireAuth, async (req, res) => {
  try {
    const orderRef = String(req.body.orderRef || "").trim();
    const orderType = String(req.body.orderType || "FOOD").toUpperCase();
    const orderAmount = Number(req.body.orderAmount || 0);
    const sellerId = Number(req.body.sellerId);
    const reason = String(req.body.reason || "").toUpperCase();
    const description = String(req.body.description || "").trim();
    const photoUrl = String(req.body.photoUrl || "").trim();
    const pickupAt = new Date(req.body.pickupAt);

    if (!orderRef) {
      return res.status(400).json({ error: "Order reference ID is required." });
    }
    if (!Number.isInteger(sellerId) || sellerId <= 0) {
      return res.status(400).json({ error: "Valid seller ID is required." });
    }
    if (!VALID_REASONS.includes(reason)) {
      return res.status(400).json({ error: "Select a valid report reason." });
    }
    if (description.length < 10 || description.length > 500) {
      return res.status(400).json({ error: "Description must be 10 to 500 characters." });
    }
    if (Number.isNaN(pickupAt.getTime())) {
      return res.status(400).json({ error: "Valid pickup timestamp is required." });
    }

    // Enforce 24-hour reporting window after pickup
    const hoursSincePickup = (Date.now() - pickupAt.getTime()) / (1000 * 60 * 60);
    if (hoursSincePickup < 0) {
      return res.status(400).json({ error: "Pickup time cannot be in the future." });
    }
    if (hoursSincePickup > 24) {
      return res.status(400).json({
        error: "Reporting window expired. Problems must be reported within 24 hours of pickup.",
      });
    }

    const seller = await prisma.user.findUnique({ where: { id: sellerId } });
    if (!seller) {
      return res.status(404).json({ error: "Seller account not found." });
    }

    const report = await prisma.disputeReport.create({
      data: {
        orderRef,
        orderType: orderType === "BOOK" ? "BOOK" : "FOOD",
        orderAmount: roundMoney(orderAmount),
        pickupAt,
        reporterId: req.session.user.id,
        sellerId,
        reason,
        description,
        photoUrl: photoUrl || null,
        status: "OPEN",
      },
    });

    res.status(201).json({ report });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not submit dispute report." });
  }
});

// Seller submits their reply to a report
router.patch("/disputes/reports/:id/reply", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const sellerReply = String(req.body.sellerReply || "").trim();

    if (sellerReply.length < 5 || sellerReply.length > 500) {
      return res.status(400).json({ error: "Reply must be 5 to 500 characters." });
    }

    const report = await prisma.disputeReport.findUnique({ where: { id } });
    if (!report) {
      return res.status(404).json({ error: "Report not found." });
    }
    if (report.sellerId !== req.session.user.id && req.session.user.role !== "ADMIN") {
      return res.status(403).json({ error: "Only the reported seller can reply." });
    }
    if (report.status !== "OPEN") {
      return res.status(400).json({ error: "Closed reports cannot be replied to." });
    }

    const updated = await prisma.disputeReport.update({
      where: { id },
      data: {
        sellerReply,
        sellerRepliedAt: new Date(),
      },
    });

    res.json({ report: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not save seller reply." });
  }
});

// Admin resolves a report (Refund, Warn, or Reject) + Auto-Suspends Seller at 3 upheld reports in 30 days
router.patch("/disputes/reports/:id/resolve", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const decision = String(req.body.decision || "").toUpperCase();
    const adminNote = String(req.body.adminNote || "").trim();

    if (!VALID_DECISIONS.includes(decision)) {
      return res.status(400).json({
        error: "Decision must be UPHELD_REFUND, UPHELD_WARN, or REJECTED.",
      });
    }

    const report = await prisma.disputeReport.findUnique({
      where: { id },
      include: { seller: true, reporter: true },
    });

    if (!report) {
      return res.status(404).json({ error: "Report not found." });
    }
    if (report.status !== "OPEN") {
      return res.status(400).json({ error: "This report has already been resolved." });
    }

    const updatedReport = await prisma.disputeReport.update({
      where: { id },
      data: {
        status: decision,
        adminNote: adminNote || null,
        resolvedAt: new Date(),
      },
    });

    let autoSuspended = false;

    // If upheld (Refund or Warning), check 30-day rolling upheld report count
    if (decision === "UPHELD_REFUND" || decision === "UPHELD_WARN") {
      const settings = await getF1Settings();
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

      const upheldCount = await prisma.disputeReport.count({
        where: {
          sellerId: report.sellerId,
          status: { in: ["UPHELD_REFUND", "UPHELD_WARN"] },
          resolvedAt: { gte: thirtyDaysAgo },
        },
      });

      if (upheldCount >= settings.sellerReportLimit && !report.seller.isSuspended) {
        const reasonText = `Automatically suspended: ${upheldCount} upheld buyer reports within 30 days. Pending admin account review.`;
        await prisma.user.update({
          where: { id: report.sellerId },
          data: {
            isSuspended: true,
            suspendedReason: reasonText,
          },
        });
        autoSuspended = true;

        await sendAccountEmail({
          userId: report.sellerId,
          emailTo: report.seller.email,
          subject: "CampusBazaar Account Suspended - Policy Threshold Reached",
          body: `Hello ${report.seller.name},\n\nYour seller account has been automatically suspended because you received ${upheldCount} upheld reports within a 30-day period. Your listings are paused until an administrator reviews your account.\n\nReason: ${reasonText}`,
        });
      }
    }

    res.json({
      report: updatedReport,
      autoSuspended,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not resolve dispute report." });
  }
});

// Record a Student No-Show -> Auto-blocks student for 7 days after 3 missed pickups + sends email
router.post("/disputes/no-shows", requireAuth, async (req, res) => {
  try {
    const studentId = Number(req.body.studentId);
    const orderRef = String(req.body.orderRef || "").trim();

    if (!Number.isInteger(studentId) || studentId <= 0 || !orderRef) {
      return res.status(400).json({ error: "Valid student ID and order reference are required." });
    }

    const student = await prisma.user.findUnique({ where: { id: studentId } });
    if (!student) {
      return res.status(404).json({ error: "Student not found." });
    }

    const settings = await getF1Settings();

    await prisma.noShowLog.create({
      data: {
        studentId,
        orderRef,
        recordedBy: req.session.user.id,
      },
    });

    const newMissedCount = (student.missedPickupCount || 0) + 1;
    let blockedUntil = student.blockedUntil;
    let autoBlocked = false;

    if (newMissedCount >= settings.buyerNoShowLimit) {
      blockedUntil = new Date(Date.now() + settings.buyerBlockDays * 24 * 60 * 60 * 1000);
      autoBlocked = true;

      await sendAccountEmail({
        userId: student.id,
        emailTo: student.email,
        subject: `CampusBazaar Ordering Temporarily Blocked (${settings.buyerBlockDays} Days)`,
        body: `Hello ${student.name},\n\nYou have missed ${newMissedCount} scheduled order pickups (latest: ${orderRef}). Per CampusBazaar reliability rules, your account is blocked from placing new orders for ${settings.buyerBlockDays} days.\n\nBlock End Date: ${blockedUntil.toUTCString()}\n\nPlease ensure timely pickup once your restriction ends.`,
      });
    }

    const updatedStudent = await prisma.user.update({
      where: { id: studentId },
      data: {
        missedPickupCount: newMissedCount,
        blockedUntil,
      },
      select: {
        id: true,
        name: true,
        email: true,
        missedPickupCount: true,
        blockedUntil: true,
      },
    });

    res.status(201).json({
      student: updatedStudent,
      autoBlocked,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not record missed pickup." });
  }
});

// Admin lifts suspension or unblocks a user after review
router.patch("/disputes/users/:userId/unblock", requireAdmin, async (req, res) => {
  try {
    const userId = Number(req.params.userId);
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        isSuspended: false,
        suspendedReason: null,
        blockedUntil: null,
        missedPickupCount: 0,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isSuspended: true,
        blockedUntil: true,
        missedPickupCount: true,
      },
    });
    res.json({ user });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not unblock user." });
  }
});

// List all reports, blocked/suspended accounts, and sent email alerts
router.get("/disputes/overview", requireAuth, async (req, res) => {
  try {
    const isAdmin = req.session.user.role === "ADMIN";
    const userId = req.session.user.id;

    const where = isAdmin
      ? {}
      : { OR: [{ reporterId: userId }, { sellerId: userId }] };

    const [reports, restrictedUsers, emailLogs] = await Promise.all([
      prisma.disputeReport.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: {
          reporter: { select: { id: true, name: true, email: true } },
          seller: { select: { id: true, name: true, email: true, isSuspended: true } },
        },
      }),
      isAdmin
        ? prisma.user.findMany({
            where: {
              OR: [
                { isSuspended: true },
                { blockedUntil: { gt: new Date() } },
              ],
            },
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              isSuspended: true,
              suspendedReason: true,
              blockedUntil: true,
              missedPickupCount: true,
            },
          })
        : [],
      prisma.notificationLog.findMany({
        where: isAdmin ? {} : { userId },
        orderBy: { sentAt: "desc" },
        take: 20,
      }),
    ]);

    res.json({ reports, restrictedUsers, emailLogs });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load disputes overview." });
  }
});

module.exports = {
  router,
  checkUserOrderEligibility,
};