const express = require("express");
const prisma = require("../db");

const router = express.Router();

function roundMoney(val) {
  return Math.round(Number(val) * 100) / 100;
}

async function getFeePercent() {
  const row = await prisma.platformSetting.findUnique({ where: { id: 1 } });
  return row?.platformFeePercent ?? 5.0;
}

function requireAuth(req, res, next) {
  if (!req.session?.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  next();
}

// Register a stall for a club fair
router.post("/stalls", requireAuth, async (req, res) => {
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

// Record a live sale at a stall
router.post("/stalls/:stallId/sales", requireAuth, async (req, res) => {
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

// Live Leaderboard & Revenue Ranking
router.get("/leaderboard", async (_req, res) => {
  try {
    const feePercent = await getFeePercent();
    const feeRate = Number(feePercent) / 100;

    const stalls = await prisma.fairStall.findMany({
      include: {
        rep: { select: { id: true, name: true, email: true } },
        sales: { orderBy: { recordedAt: "desc" } },
      },
    });

    const leaderboard = stalls
      .map((stall) => {
        const grossSales = roundMoney(stall.sales.reduce((sum, s) => sum + s.totalAmount, 0));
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
          totalUnitsSold,
          grossSales,
          feePercent,
          platformFee,
          netPayout,
        };
      })
      .sort((a, b) => b.grossSales - a.grossSales)
      .map((entry, idx) => ({ rank: idx + 1, ...entry }));

    const summary = {
      totalStalls: leaderboard.length,
      totalGrossRevenue: roundMoney(leaderboard.reduce((s, r) => s + r.grossSales, 0)),
      totalPlatformFees: roundMoney(leaderboard.reduce((s, r) => s + r.platformFee, 0)),
      totalNetPayouts: roundMoney(leaderboard.reduce((s, r) => s + r.netPayout, 0)),
      feePercent,
    };

    res.json({ leaderboard, summary });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load live stall leaderboard." });
  }
});

// Per-Club Payout Report
router.get("/stalls/:stallId/payout-report", requireAuth, async (req, res) => {
  try {
    const stallId = Number(req.params.stallId);
    const feePercent = await getFeePercent();
    const feeRate = Number(feePercent) / 100;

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
        platformFeePercent: feePercent,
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

module.exports = router;