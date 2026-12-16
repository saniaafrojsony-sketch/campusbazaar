// Seller trust score helper.
// Trust score = weighted average of four 0-100 components:
//   1. average rating (stars / 5 * 100)
//   2. completed orders (reaches 100 at the admin-set target)
//   3. upheld reports (100 minus 25 per upheld report)
//   4. missed pickups (100 minus 25 per missed pickup)
// The admin sets the weights and the alert threshold in PlatformSetting.

const prisma = require("./db");

// Accounts that should have a seller trust score and appear in the admin
// monitor: seller accounts plus any non-admin user who owns a listing or
// rental, has received a rating, or has seller-side order/report history.
function sellerAccountWhere() {
  return {
    role: { not: "ADMIN" },
    OR: [
      { role: "SELLER" },
      { ratingsReceived: { some: {} } },
      { foodListings: { some: {} } },
      { bookListings: { some: {} } },
      { ownedRentals: { some: {} } },
      { sellerOrders: { some: {} } },
      { reportsReceived: { some: {} } },
    ],
  };
}

const TRUST_DEFAULTS = {
  trustWeightRating: 60,
  trustWeightCompleted: 20,
  trustWeightReports: 10,
  trustWeightMissed: 10,
  trustCompletedTarget: 20,
  trustAlertThreshold: 60,
};

async function getTrustSettings() {
  const row = await prisma.platformSetting.findUnique({ where: { id: 1 } });
  const s = row || {};
  return {
    trustWeightRating: Number(s.trustWeightRating ?? TRUST_DEFAULTS.trustWeightRating),
    trustWeightCompleted: Number(
      s.trustWeightCompleted ?? TRUST_DEFAULTS.trustWeightCompleted,
    ),
    trustWeightReports: Number(
      s.trustWeightReports ?? TRUST_DEFAULTS.trustWeightReports,
    ),
    trustWeightMissed: Number(
      s.trustWeightMissed ?? TRUST_DEFAULTS.trustWeightMissed,
    ),
    trustCompletedTarget: Math.max(
      1,
      Number(s.trustCompletedTarget ?? TRUST_DEFAULTS.trustCompletedTarget),
    ),
    trustAlertThreshold: Number(
      s.trustAlertThreshold ?? TRUST_DEFAULTS.trustAlertThreshold,
    ),
  };
}

function round1(value) {
  return Math.round(Number(value) * 10) / 10;
}

// Read the live counts and calculate the trust score without saving anything.
async function computeTrustStats(sellerId, settings) {
  const trustSettings = settings || (await getTrustSettings());

  const [ratingAgg, foodCompleted, rentalsReturned, upheldReports, seller] =
    await Promise.all([
      prisma.rating.aggregate({
        where: { sellerId },
        _avg: { stars: true },
        _count: { _all: true },
      }),
      prisma.foodOrder.count({
        where: { sellerId, status: "COMPLETED" },
      }),
      prisma.bookRental.count({
        where: { ownerId: sellerId, status: "RETURNED" },
      }),
      prisma.disputeReport.count({
        where: {
          sellerId,
          status: { in: ["UPHELD_REFUND", "UPHELD_WARN"] },
        },
      }),
      prisma.user.findUnique({
        where: { id: sellerId },
        select: { missedPickupCount: true },
      }),
    ]);

  const ratingCount = ratingAgg._count._all;
  const rawAverageRating = ratingAgg._avg.stars || 0;
  const averageRating = ratingCount > 0 ? round1(rawAverageRating) : 0;
  const completedOrders = foodCompleted + rentalsReturned;
  const missedPickups = seller ? seller.missedPickupCount || 0 : 0;

  const hasHistory =
    ratingCount > 0 ||
    completedOrders > 0 ||
    upheldReports > 0 ||
    missedPickups > 0;

  // With no ratings yet, the rating part stays neutral instead of counting
  // as zero stars. A seller with no history at all starts at 100.
  const ratingComponent =
    ratingCount > 0 ? (rawAverageRating / 5) * 100 : 100;
  const completedComponent = Math.min(
    completedOrders / trustSettings.trustCompletedTarget,
    1,
  ) * 100;
  const reportsComponent = Math.max(0, 100 - upheldReports * 25);
  const missedComponent = Math.max(0, 100 - missedPickups * 25);

  const totalWeight =
    trustSettings.trustWeightRating +
    trustSettings.trustWeightCompleted +
    trustSettings.trustWeightReports +
    trustSettings.trustWeightMissed;

  const trustScore = !hasHistory
    ? 100
    : totalWeight > 0
      ? round1(
          (ratingComponent * trustSettings.trustWeightRating +
            completedComponent * trustSettings.trustWeightCompleted +
            reportsComponent * trustSettings.trustWeightReports +
            missedComponent * trustSettings.trustWeightMissed) /
            totalWeight,
        )
      : 0;

  return {
    sellerId,
    averageRating,
    ratingCount,
    completedOrders,
    upheldReports,
    missedPickups,
    hasHistory,
    trustScore,
    threshold: trustSettings.trustAlertThreshold,
  };
}

// Recalculate and save the seller's public trust numbers. When the score is
// below the admin-set threshold, write an alert for every admin account
// (at most once per 24 hours per seller so ratings do not spam the inbox).
async function refreshSellerTrust(sellerId, options = {}) {
  const notify = options.notify !== false;
  const settings = await getTrustSettings();
  const stats = await computeTrustStats(sellerId, settings);

  const previous = await prisma.user.findUnique({
    where: { id: sellerId },
    select: { trustAlertSentAt: true },
  });
  if (!previous) return stats;

  await prisma.user.update({
    where: { id: sellerId },
    data: {
      trustScore: stats.trustScore,
      averageRating: stats.averageRating,
      ratingCount: stats.ratingCount,
      trustUpdatedAt: new Date(),
    },
  });

  const hasActivity = stats.hasHistory;

  const now = new Date();
  const recentAlert =
    previous.trustAlertSentAt &&
    now.getTime() - new Date(previous.trustAlertSentAt).getTime() <
      24 * 60 * 60 * 1000;

  let alertSent = false;

  if (notify && hasActivity && stats.trustScore < stats.threshold && !recentAlert) {
    const seller = await prisma.user.findUnique({
      where: { id: sellerId },
      select: { name: true, email: true },
    });
    const admins = await prisma.user.findMany({
      where: { role: "ADMIN" },
      select: { id: true, email: true, name: true },
    });

    if (admins.length > 0) {
      for (const admin of admins) {
        await prisma.notificationLog.create({
          data: {
            userId: admin.id,
            emailTo: admin.email,
            subject: "CampusBazaar: Seller trust score below threshold",
            body:
              `Hello ${admin.name},\n\n` +
              `${seller ? seller.name : "A seller"} (${seller ? seller.email : sellerId}) ` +
              `has a trust score of ${stats.trustScore}, below the alert threshold of ${stats.threshold}.\n\n` +
              `Average rating: ${stats.averageRating} (${stats.ratingCount} ratings)\n` +
              `Completed orders: ${stats.completedOrders}\n` +
              `Upheld reports: ${stats.upheldReports}\n` +
              `Missed pickups: ${stats.missedPickups}\n\n` +
              `Please review this account together with the seller suspension rule.`,
          },
        });
      }

      await prisma.user.update({
        where: { id: sellerId },
        data: { trustAlertSentAt: now },
      });
      alertSent = true;
    }
  } else if (stats.trustScore >= stats.threshold && previous.trustAlertSentAt) {
    await prisma.user.update({
      where: { id: sellerId },
      data: { trustAlertSentAt: null },
    });
  }

  return { ...stats, alertSent };
}

async function refreshSellerTrustIfSellerLike(userId, options = {}) {
  const seller = await prisma.user.findFirst({
    where: { id: userId, ...sellerAccountWhere() },
    select: { id: true },
  });
  if (!seller) return null;
  return refreshSellerTrust(userId, options);
}

async function refreshAllSellersTrust(options = {}) {
  const sellers = await prisma.user.findMany({
    where: sellerAccountWhere(),
    select: { id: true },
  });
  const results = [];
  for (const seller of sellers) {
    results.push(await refreshSellerTrust(seller.id, options));
  }
  return results;
}

module.exports = {
  TRUST_DEFAULTS,
  sellerAccountWhere,
  computeTrustStats,
  getTrustSettings,
  refreshSellerTrust,
  refreshSellerTrustIfSellerLike,
  refreshAllSellersTrust,
};
