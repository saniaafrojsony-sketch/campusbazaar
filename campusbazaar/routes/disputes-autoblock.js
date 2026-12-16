const express = require("express");
const prisma = require("../db");
 feature/disputes-autoblock-Faria

const { refreshSellerTrust, refreshSellerTrustIfSellerLike } = require("../trust");
 main

const router = express.Router();

const VALID_REASONS = ["SPOILED_FOOD", "WRONG_ITEM", "DAMAGED_BOOK", "OTHER"];
const VALID_DECISIONS = ["UPHELD_REFUND", "UPHELD_WARN", "REJECTED"];

function roundMoney(val) {
  return Math.round(Number(val) * 100) / 100;
}

async function getBlockSettings() {
  const row = await prisma.platformSetting.findUnique({ where: { id: 1 } });
  return {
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

async function sendAccountEmail({ userId, emailTo, subject, body }) {
  return prisma.notificationLog.create({
    data: { userId, emailTo, subject, body },
  });
}

// Student files a report within 24 hours of pickup
router.post("/reports", requireAuth, async (req, res) => {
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

// Seller submits their reply
router.patch("/reports/:id/reply", requireAuth, async (req, res) => {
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
      data: { sellerReply, sellerRepliedAt: new Date() },
    });

    res.json({ report: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not save seller reply." });
  }
});

// Admin resolves report + auto-suspends seller at 3 upheld reports in 30 days
router.patch("/reports/:id/resolve", requireAdmin, async (req, res) => {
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
      include: { seller: true },
    });

    if (!report) {
      return res.status(404).json({ error: "Report not found." });
    }
    if (report.status !== "OPEN") {
      return res.status(400).json({ error: "This report has already been resolved." });
    }

    const updatedReport = await prisma.disputeReport.update({
      where: { id },
      data: { status: decision, adminNote: adminNote || null, resolvedAt: new Date() },
    });

    let autoSuspended = false;

    if (decision === "UPHELD_REFUND" || decision === "UPHELD_WARN") {
      const settings = await getBlockSettings();
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

      const upheldCount = await prisma.disputeReport.count({
        where: {
          sellerId: report.sellerId,
          status: { in: ["UPHELD_REFUND", "UPHELD_WARN"] },
          resolvedAt: { gte: thirtyDaysAgo },
        },
      });

      if (upheldCount >= settings.sellerReportLimit && !report.seller.isSuspended) {
        const reasonText = `Automatically suspended: ${upheldCount} upheld buyer reports within 30 days. Pending admin review.`;
        await prisma.user.update({
          where: { id: report.sellerId },
          data: { isSuspended: true, suspendedReason: reasonText },
        });
        autoSuspended = true;

        await sendAccountEmail({
          userId: report.sellerId,
          emailTo: report.seller.email,
          subject: "CampusBazaar Seller Account Suspended",
          body: `Hello ${report.seller.name},\n\nYour seller account has been automatically suspended after ${upheldCount} upheld reports in 30 days. An admin will review your account.\n\nReason: ${reasonText}`,
        });
      }
    }

 feature/disputes-autoblock-Faria

    await refreshSellerTrust(report.sellerId);
 main
    res.json({ report: updatedReport, autoSuspended });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not resolve dispute report." });
  }
});

// Record student no-show -> auto-blocks for 7 days after 3 missed pickups + sends email
router.post("/no-shows", requireAuth, async (req, res) => {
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

    const settings = await getBlockSettings();

    await prisma.noShowLog.create({
      data: { studentId, orderRef, recordedBy: req.session.user.id },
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
        subject: `CampusBazaar Ordering Blocked for ${settings.buyerBlockDays} Days`,
        body: `Hello ${student.name},\n\nYou missed ${newMissedCount} scheduled order pickups (latest: ${orderRef}). Your account is blocked from placing new orders for ${settings.buyerBlockDays} days.\n\nBlock End Date: ${blockedUntil.toUTCString()}`,
      });
    }

    const updatedStudent = await prisma.user.update({
      where: { id: studentId },
      data: { missedPickupCount: newMissedCount, blockedUntil },
      select: { id: true, name: true, email: true, missedPickupCount: true, blockedUntil: true },
    });

 feature/disputes-autoblock-Faria

    // Missed pickups are one of the seller trust factors.
    await refreshSellerTrustIfSellerLike(studentId);

 main
    res.status(201).json({ student: updatedStudent, autoBlocked });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not record missed pickup." });
  }
});

// Admin lifts suspension or unblocks a user
router.patch("/users/:userId/unblock", requireAdmin, async (req, res) => {
  try {
    const userId = Number(req.params.userId);
    const user = await prisma.user.update({
      where: { id: userId },
      data: { isSuspended: false, suspendedReason: null, blockedUntil: null, missedPickupCount: 0 },
      select: { id: true, name: true, email: true, role: true, isSuspended: true, blockedUntil: true, missedPickupCount: true },
    });
 feature/disputes-autoblock-Faria

    await refreshSellerTrustIfSellerLike(userId);
 main
    res.json({ user });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not unblock user." });
  }
});

// Fetch reports, restricted users, and email logs
router.get("/overview", requireAuth, async (req, res) => {
  try {
    const isAdmin = req.session.user.role === "ADMIN";
    const userId = req.session.user.id;
    const where = isAdmin ? {} : { OR: [{ reporterId: userId }, { sellerId: userId }] };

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
            where: { OR: [{ isSuspended: true }, { blockedUntil: { gt: new Date() } }] },
            select: { id: true, name: true, email: true, role: true, isSuspended: true, suspendedReason: true, blockedUntil: true, missedPickupCount: true },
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

module.exports = router;