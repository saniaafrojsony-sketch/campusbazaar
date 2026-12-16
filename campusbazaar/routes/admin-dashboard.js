const express = require("express");
const prisma = require("../db");

const router = express.Router();

function roundMoney(value) {
  return Math.round(Number(value) * 100) / 100;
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

function monthKey(date) {
  const d = new Date(date);
  return (
    d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0")
  );
}

function buildLastSixMonths() {
  const now = new Date();
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)
    );
    const key =
      d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0");
    const label = d.toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
    months.push({
      month: key,
      label,
      paymentsCount: 0,
      grossVolume: 0,
      feeIncome: 0,
      ordersCount: 0,
    });
  }
  return months;
}

router.get("/dashboard", requireAdmin, async (_req, res) => {
  try {
    const now = new Date();
    const sixMonthsAgo = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1)
    );

    const [
      users,
      foods,
      books,
      payments,
      pendingQueueCount,
      orders,
      openReports,
    ] = await Promise.all([
      prisma.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isSuspended: true,
          blockedUntil: true,
        },
      }),
      prisma.foodListing.findMany({
        select: {
          id: true,
          category: true,
          status: true,
          quantityLeft: true,
          orderCutoff: true,
        },
      }),
      prisma.bookListing.findMany({
        select: {
          id: true,
          itemType: true,
          courseCode: true,
          status: true,
        },
      }),
      prisma.payment.findMany({
        include: {
          earner: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.payment.count({
        where: { status: { in: ["PENDING", "HELD", "DISPUTED"] } },
      }),
      prisma.foodOrder
        ? prisma.foodOrder.findMany({
            include: {
              seller: { select: { id: true, name: true, email: true } },
            },
          })
        : Promise.resolve([]),
      prisma.disputeReport
        ? prisma.disputeReport.count({ where: { status: "OPEN" } })
        : Promise.resolve(0),
    ]);

    // 1. Users summary
    const usersByRole = { STUDENT: 0, SELLER: 0, ADMIN: 0 };
    let restrictedUsers = 0;
    for (const u of users) {
      usersByRole[u.role] = (usersByRole[u.role] || 0) + 1;
      if (u.isSuspended || (u.blockedUntil && new Date(u.blockedUntil) > now)) {
        restrictedUsers += 1;
      }
    }

    // 2. Active listings (open food + open books)
    const openFoods = foods.filter(
      (f) =>
        f.status === "OPEN" &&
        f.quantityLeft > 0 &&
        new Date(f.orderCutoff) > now
    ).length;
    const openBooks = books.filter((b) => b.status === "OPEN").length;
    const reservedBooks = books.filter((b) => b.status === "RESERVED").length;
    const activeListings = openFoods + openBooks;

    // 3. Fee income (sum of platformFee on finalized RELEASED / AUTHORIZED payments, including split adjustments)
    const settledPayments = payments.filter(
      (p) => p.status === "RELEASED" || p.status === "AUTHORIZED"
    );
    const paymentFeeIncome = roundMoney(
      settledPayments.reduce((sum, p) => sum + p.platformFee, 0)
    );

    const completedOrders = orders.filter((o) => o.status === "COMPLETED");
    const orderFeeIncome = roundMoney(
      completedOrders.reduce((sum, o) => sum + (o.platformFee || 0), 0)
    );

    const totalFeeIncome = roundMoney(paymentFeeIncome + orderFeeIncome);

    // 4. Monthly analytics for the last 6 months
    const months = buildLastSixMonths();
    const monthMap = new Map(months.map((m) => [m.month, m]));

    for (const p of settledPayments) {
      if (new Date(p.createdAt) < sixMonthsAgo) continue;
      const bucket = monthMap.get(monthKey(p.createdAt));
      if (!bucket) continue;
      if (p.taskType !== "ADJUSTMENT") {
        bucket.paymentsCount += 1;
      }
      bucket.grossVolume = roundMoney(bucket.grossVolume + p.amount);
      bucket.feeIncome = roundMoney(bucket.feeIncome + p.platformFee);
    }

    for (const o of completedOrders) {
      if (new Date(o.placedAt) < sixMonthsAgo) continue;
      const bucket = monthMap.get(monthKey(o.placedAt));
      if (!bucket) continue;
      bucket.ordersCount += 1;
      bucket.feeIncome = roundMoney(bucket.feeIncome + (o.platformFee || 0));
    }

    // 5. Top sellers / earners
    const sellerMap = new Map();
    const ensureSeller = (userObj) => {
      if (!userObj) return null;
      if (!sellerMap.has(userObj.id)) {
        sellerMap.set(userObj.id, {
          userId: userObj.id,
          name: userObj.name,
          email: userObj.email,
          completedCount: 0,
          grossSales: 0,
          netEarned: 0,
        });
      }
      return sellerMap.get(userObj.id);
    };

    for (const p of settledPayments) {
      const entry = ensureSeller(p.earner);
      if (!entry) continue;
      if (p.taskType !== "ADJUSTMENT") entry.completedCount += 1;
      entry.grossSales = roundMoney(entry.grossSales + p.amount);
      entry.netEarned = roundMoney(entry.netEarned + p.netAmount);
    }

    for (const o of completedOrders) {
      const entry = ensureSeller(o.seller);
      if (!entry) continue;
      entry.completedCount += 1;
      entry.grossSales = roundMoney(entry.grossSales + o.totalAmount);
      entry.netEarned = roundMoney(
        entry.netEarned + (o.totalAmount - (o.platformFee || 0))
      );
    }

    const topSellers = [...sellerMap.values()]
      .sort((a, b) => b.grossSales - a.grossSales)
      .slice(0, 6);

    // 6. Popular categories (food categories, books, other items, common course codes)
    const categoryCounts = new Map();
    const bumpCategory = (label) => {
      categoryCounts.set(label, (categoryCounts.get(label) || 0) + 1);
    };

    for (const f of foods) {
      bumpCategory(`Food: ${f.category}`);
    }
    for (const b of books) {
      bumpCategory(b.itemType === "OTHER" ? "Marketplace: Other items" : "Marketplace: Books");
      if (b.courseCode) {
        bumpCategory(`Course: ${b.courseCode}`);
      }
    }

    const popularCategories = [...categoryCounts.entries()]
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    res.json({
      stats: {
        totalUsers: users.length,
        usersByRole,
        restrictedUsers,
        activeListings,
        openFoods,
        openBooks,
        reservedBooks,
        totalOrders: orders.length,
        openReports,
        paymentFeeIncome,
        orderFeeIncome,
        feeIncome: totalFeeIncome,
        pendingQueueCount,
      },
      monthlyAnalytics: months,
      topSellers,
      popularCategories,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load admin dashboard." });
  }
});

module.exports = router;
