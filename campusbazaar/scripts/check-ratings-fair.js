// End-to-end check for seller ratings/trust and fair stall booking.
//
// It creates temporary accounts and data, runs every step against the local
// server, prints PASS/FAIL, then removes the test data and restores settings.
//
// Run it while the dev server is up:
//   npm run check:ratings

const bcrypt = require("bcryptjs");
const prisma = require("../db");

const base = process.env.BASE_URL || "http://localhost:3000";

const tempEmails = [
  "check-rating-seller@local.test",
  "check-rating-buyer@local.test",
  "check-rating-admin@local.test",
  "check-fair-rep-a@local.test",
  "check-fair-rep-a2@local.test",
  "check-fair-rep-b@local.test",
  "check-fair-rep-c@local.test",
  "check-fair-rep-d@local.test",
];

const results = [];
let maxLogIdBefore = 0;
let settingsSnapshot = null;
let existingUserSnapshots = [];

function check(label, passed, detail) {
  results.push({ label, passed, detail });
  console.log(
    (passed ? "PASS  " : "FAIL  ") +
      label +
      (detail ? "  (" + detail + ")" : ""),
  );
}

function near(actual, expected) {
  return Math.abs(Number(actual) - Number(expected)) < 0.05;
}

async function call(path, options = {}, cookie) {
  const headers = { "Content-Type": "application/json" };
  if (cookie) headers.Cookie = cookie;

  const res = await fetch(base + path, { ...options, headers });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch (error) {
    body = text;
  }

  const setCookies =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [res.headers.get("set-cookie") || ""];

  return {
    status: res.status,
    body,
    cookie: setCookies
      .map((item) => item.split(";")[0])
      .filter(Boolean)
      .join("; "),
  };
}

async function login(email, password) {
  const res = await call("/api/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  return res.status === 200 ? res.cookie : null;
}

async function makeUser(name, email, role) {
  const passwordHash = await bcrypt.hash("test1234", 10);
  return prisma.user.create({ data: { name, email, passwordHash, role } });
}

function isoDate(daysAhead) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysAhead);
  return date.toISOString().slice(0, 10);
}

function findFair(fairs, id) {
  return fairs.find((fair) => fair.id === id);
}

async function cleanupTempData() {
  const users = await prisma.user.findMany({
    where: { email: { in: tempEmails } },
    select: { id: true },
  });
  const userIds = users.map((user) => user.id);

  if (userIds.length > 0) {
    const fairs = await prisma.fair.findMany({
      where: { createdById: { in: userIds } },
      select: { id: true },
    });
    const fairIds = fairs.map((fair) => fair.id);

    await prisma.fairStall.deleteMany({
      where: {
        OR: [
          { repId: { in: userIds } },
          ...(fairIds.length ? [{ fairId: { in: fairIds } }] : []),
        ],
      },
    });
    await prisma.stallApplication.deleteMany({
      where: {
        OR: [
          { repId: { in: userIds } },
          ...(fairIds.length ? [{ fairId: { in: fairIds } }] : []),
        ],
      },
    });
    await prisma.fair.deleteMany({ where: { createdById: { in: userIds } } });
    await prisma.rating.deleteMany({
      where: {
        OR: [{ raterId: { in: userIds } }, { sellerId: { in: userIds } }],
      },
    });
    await prisma.notificationLog.deleteMany({
      where: { userId: { in: userIds } },
    });
    await prisma.bookRental.deleteMany({
      where: {
        OR: [{ ownerId: { in: userIds } }, { renterId: { in: userIds } }],
      },
    });
    await prisma.foodOrder.deleteMany({
      where: {
        OR: [{ studentId: { in: userIds } }, { sellerId: { in: userIds } }],
      },
    });
    await prisma.foodListing.deleteMany({
      where: { sellerId: { in: userIds } },
    });
    await prisma.bookListing.deleteMany({
      where: { sellerId: { in: userIds } },
    });
    await prisma.disputeReport.deleteMany({
      where: {
        OR: [{ reporterId: { in: userIds } }, { sellerId: { in: userIds } }],
      },
    });
    await prisma.noShowLog.deleteMany({
      where: { studentId: { in: userIds } },
    });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }

  await prisma.notificationLog.deleteMany({
    where: { id: { gt: maxLogIdBefore } },
  });
}

async function restoreSnapshots() {
  if (settingsSnapshot) {
    const { id, updatedAt, ...data } = settingsSnapshot;
    await prisma.platformSetting.upsert({
      where: { id: 1 },
      update: data,
      create: { id: 1, ...data },
    });
  } else {
    await prisma.platformSetting.deleteMany({ where: { id: 1 } });
  }

  for (const user of existingUserSnapshots) {
    await prisma.user
      .update({
        where: { id: user.id },
        data: {
          trustScore: user.trustScore,
          averageRating: user.averageRating,
          ratingCount: user.ratingCount,
          trustAlertSentAt: user.trustAlertSentAt,
          trustUpdatedAt: user.trustUpdatedAt,
        },
      })
      .catch(() => {});
  }
}

function settingsPayload(source, trust) {
  return {
    minFoodPrice: source.minFoodPrice ?? 20,
    maxFoodPrice: source.maxFoodPrice ?? 500,
    weeklyPriceDropPercent: source.weeklyPriceDropPercent ?? 10,
    likeNewFactor: source.likeNewFactor ?? 0.75,
    goodFactor: source.goodFactor ?? 0.6,
    fairFactor: source.fairFactor ?? 0.4,
    ...trust,
  };
}

async function main() {
  let health;
  try {
    health = await call("/api/health");
  } catch (error) {
    console.log("Server is not reachable at " + base);
    console.log("Start it first:  cd campusbazaar  &&  npm run dev");
    process.exitCode = 1;
    return;
  }
  check("Server is up", health.status === 200);

  const maxLog = await prisma.notificationLog.aggregate({
    _max: { id: true },
  });
  maxLogIdBefore = maxLog._max.id || 0;

  await cleanupTempData();
  settingsSnapshot = await prisma.platformSetting.findUnique({
    where: { id: 1 },
  });
  existingUserSnapshots = await prisma.user.findMany({
    select: {
      id: true,
      trustScore: true,
      averageRating: true,
      ratingCount: true,
      trustAlertSentAt: true,
      trustUpdatedAt: true,
    },
  });

  const seller = await makeUser("Check Rating Seller", tempEmails[0], "SELLER");
  const buyer = await makeUser("Check Rating Buyer", tempEmails[1], "STUDENT");
  const admin = await makeUser("Check Fair Admin", tempEmails[2], "ADMIN");
  const repA = await makeUser("Rep Robotics", tempEmails[3], "STUDENT");
  const repA2 = await makeUser("Rep Robotics Two", tempEmails[4], "STUDENT");
  const repB = await makeUser("Rep Art", tempEmails[5], "STUDENT");
  const repC = await makeUser("Rep Music", tempEmails[6], "STUDENT");
  const repD = await makeUser("Rep Chess", tempEmails[7], "STUDENT");

  const sellerCookie = await login(tempEmails[0], "test1234");
  const buyerCookie = await login(tempEmails[1], "test1234");
  const adminCookie = await login(tempEmails[2], "test1234");
  const repACookie = await login(tempEmails[3], "test1234");
  const repA2Cookie = await login(tempEmails[4], "test1234");
  const repBCookie = await login(tempEmails[5], "test1234");
  const repCCookie = await login(tempEmails[6], "test1234");
  const repDCookie = await login(tempEmails[7], "test1234");

  check(
    "All temporary accounts can log in",
    Boolean(
      sellerCookie &&
        buyerCookie &&
        adminCookie &&
        repACookie &&
        repA2Cookie &&
        repBCookie &&
        repCCookie &&
        repDCookie,
    ),
  );

  // ---------- Admin trust settings ----------

  const baseTrust = {
    trustWeightRating: 60,
    trustWeightCompleted: 20,
    trustWeightReports: 10,
    trustWeightMissed: 10,
    trustCompletedTarget: 20,
    trustAlertThreshold: 60,
  };
  const settingsSource = settingsSnapshot || {};

  const nonAdminSettings = await call(
    "/api/admin/settings",
    {
      method: "PATCH",
      body: JSON.stringify(settingsPayload(settingsSource, baseTrust)),
    },
    sellerCookie,
  );
  check("Non-admin cannot change trust settings", nonAdminSettings.status === 403);

  const zeroWeights = await call(
    "/api/admin/settings",
    {
      method: "PATCH",
      body: JSON.stringify(
        settingsPayload(settingsSource, {
          ...baseTrust,
          trustWeightRating: 0,
          trustWeightCompleted: 0,
          trustWeightReports: 0,
          trustWeightMissed: 0,
        }),
      ),
    },
    adminCookie,
  );
  check("All-zero trust weights are rejected", zeroWeights.status === 400);

  const badThreshold = await call(
    "/api/admin/settings",
    {
      method: "PATCH",
      body: JSON.stringify(
        settingsPayload(settingsSource, {
          ...baseTrust,
          trustAlertThreshold: 150,
        }),
      ),
    },
    adminCookie,
  );
  check("Threshold above 100 is rejected", badThreshold.status === 400);

  const savedSettings = await call(
    "/api/admin/settings",
    {
      method: "PATCH",
      body: JSON.stringify(settingsPayload(settingsSource, baseTrust)),
    },
    adminCookie,
  );
  check(
    "Admin saves trust weights and alert threshold",
    savedSettings.status === 200 &&
      savedSettings.body.settings.trustWeightRating === 60 &&
      savedSettings.body.settings.trustAlertThreshold === 60,
  );

  // ---------- Food listing, completion, rating and trust ----------

  const now = Date.now();
  const foodName = "Check Meal " + now.toString().slice(-5);
  const foodListing = await call(
    "/api/seller/foods",
    {
      method: "POST",
      body: JSON.stringify({
        name: foodName,
        price: 120,
        quantityCap: 10,
        category: "MAIN",
        pickupPoint: "Campus",
        maxPerOrder: 5,
        orderCutoff: new Date(now + 60 * 60 * 1000).toISOString(),
        pickupStart: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
        pickupEnd: new Date(now + 4 * 60 * 60 * 1000).toISOString(),
      }),
    },
    sellerCookie,
  );
  check("Seller creates a food listing", foodListing.status === 201);
  const foodListingId = foodListing.body.food && foodListing.body.food.id;

  const placed = await call(
    "/api/orders",
    {
      method: "POST",
      body: JSON.stringify({ foodListingId, quantity: 1 }),
    },
    buyerCookie,
  );
  check("Buyer places a food order", placed.status === 201 && Boolean(placed.body.order));
  const order = placed.body.order;

  const earlyRating = await call(
    "/api/orders/" + order.id + "/rating",
    {
      method: "POST",
      body: JSON.stringify({ stars: 5, comment: "Too early" }),
    },
    buyerCookie,
  );
  check("Rating before completion is rejected", earlyRating.status === 400);

  const verified = await call(
    "/api/seller/orders/" + order.id + "/verify",
    {
      method: "PATCH",
      body: JSON.stringify({ code: order.handoverCode }),
    },
    sellerCookie,
  );
  check(
    "Seller verifies handover and order is completed",
    verified.status === 200 && verified.body.order.status === "COMPLETED",
  );

  const profileAfterComplete = await call("/api/sellers/" + seller.id);
  check(
    "New seller trust reflects completed order with neutral no-rating component",
    profileAfterComplete.status === 200 &&
      near(profileAfterComplete.body.seller.trustScore, 81) &&
      profileAfterComplete.body.seller.completedOrders === 1 &&
      profileAfterComplete.body.seller.isSuspended === false,
  );

  const badStars = await call(
    "/api/orders/" + order.id + "/rating",
    {
      method: "POST",
      body: JSON.stringify({ stars: 0, comment: "Invalid" }),
    },
    buyerCookie,
  );
  const longComment = await call(
    "/api/orders/" + order.id + "/rating",
    {
      method: "POST",
      body: JSON.stringify({ stars: 5, comment: "x".repeat(501) }),
    },
    buyerCookie,
  );
  check(
    "Invalid stars and too-long comments are rejected",
    badStars.status === 400 && longComment.status === 400,
  );

  const ratingComment = "Food was cold at pickup.";
  const firstRating = await call(
    "/api/orders/" + order.id + "/rating",
    {
      method: "POST",
      body: JSON.stringify({ stars: 1, comment: ratingComment }),
    },
    buyerCookie,
  );
  check(
    "Buyer rates completed food order 1 star and trust drops",
    firstRating.status === 201 &&
      firstRating.body.rating.stars === 1 &&
      near(firstRating.body.sellerTrust.averageRating, 1) &&
      near(firstRating.body.sellerTrust.trustScore, 33),
  );

  const duplicateRating = await call(
    "/api/orders/" + order.id + "/rating",
    {
      method: "POST",
      body: JSON.stringify({ stars: 5, comment: "Second try" }),
    },
    buyerCookie,
  );
  check("Only one rating per completed transaction", duplicateRating.status === 409);

  const strangerRating = await call(
    "/api/orders/" + order.id + "/rating",
    {
      method: "POST",
      body: JSON.stringify({ stars: 5 }),
    },
    repACookie,
  );
  const badOrderId = await call(
    "/api/orders/not-a-number/rating",
    {
      method: "POST",
      body: JSON.stringify({ stars: 5 }),
    },
    buyerCookie,
  );
  check(
    "Other users cannot rate the order and bad ids are rejected",
    strangerRating.status === 404 && badOrderId.status === 400,
  );

  const alertRows = await prisma.notificationLog.findMany({
    where: {
      userId: admin.id,
      subject: { contains: "trust score", mode: "insensitive" },
    },
  });
  check(
    "Admin receives a trust alert below threshold",
    alertRows.length >= 1 &&
      alertRows.some((row) => row.body.includes(tempEmails[0])),
  );

  const myOrders = await call("/api/my-orders", {}, buyerCookie);
  const ratedOrder = (myOrders.body.orders || []).find((item) => item.id === order.id);
  check(
    "My orders shows the saved rating and seller trust",
    myOrders.status === 200 &&
      ratedOrder &&
      ratedOrder.rating &&
      ratedOrder.rating.stars === 1 &&
      ratedOrder.rating.comment === ratingComment &&
      near(ratedOrder.seller.trustScore, 33),
  );

  const sellerOrders = await call("/api/seller/orders", {}, sellerCookie);
  const sellerOrder = (sellerOrders.body.orders || []).find((item) => item.id === order.id);
  check(
    "Seller dashboard orders include the student rating",
    sellerOrders.status === 200 &&
      sellerOrder &&
      sellerOrder.rating &&
      sellerOrder.rating.stars === 1,
  );

  const foodSearch = await call("/api/foods?q=" + encodeURIComponent(foodName));
  const foodRow = (foodSearch.body.foods || []).find((item) => item.id === foodListingId);
  check(
    "Food listings expose average rating and trust score",
    foodSearch.status === 200 &&
      foodRow &&
      foodRow.seller.id === seller.id &&
      near(foodRow.seller.averageRating, 1) &&
      near(foodRow.seller.trustScore, 33) &&
      foodRow.seller.ratingCount === 1,
  );

  const bookTitle = "Check Trust Book " + now.toString().slice(-5);
  const bookCreate = await call(
    "/api/seller/books",
    {
      method: "POST",
      body: JSON.stringify({
        title: bookTitle,
        itemType: "BOOK",
        condition: "GOOD",
        originalPrice: 1000,
        askingPrice: 700,
        floorPrice: 400,
      }),
    },
    sellerCookie,
  );
  const bookSearch = await call("/api/books?q=" + encodeURIComponent(bookTitle));
  const bookRow = (bookSearch.body.books || []).find(
    (item) => item.title === bookTitle,
  );
  check(
    "Book listings expose average rating and trust score",
    bookCreate.status === 201 &&
      bookSearch.status === 200 &&
      bookRow &&
      bookRow.seller.id === seller.id &&
      near(bookRow.seller.trustScore, 33),
  );

  const profileWithReviews = await call("/api/sellers/" + seller.id);
  check(
    "Public seller profile shows reviews and trust numbers",
    profileWithReviews.status === 200 &&
      profileWithReviews.body.seller.averageRating === 1 &&
      profileWithReviews.body.seller.ratingCount === 1 &&
      profileWithReviews.body.seller.trustScore === 33 &&
      profileWithReviews.body.ratings.length === 1 &&
      profileWithReviews.body.ratings[0].comment === ratingComment,
  );

  // Upheld report updates trust.
  const report = await call(
    "/api/disputes/reports",
    {
      method: "POST",
      body: JSON.stringify({
        orderRef: "CHECK-RATING-1",
        orderType: "FOOD",
        orderAmount: 120,
        sellerId: seller.id,
        reason: "WRONG_ITEM",
        description: "The order was wrong and the seller did not fix it.",
        pickupAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
      }),
    },
    buyerCookie,
  );
  const resolved = await call(
    "/api/disputes/reports/" + (report.body.report && report.body.report.id) + "/resolve",
    {
      method: "PATCH",
      body: JSON.stringify({ decision: "UPHELD_WARN", adminNote: "Upheld in check." }),
    },
    adminCookie,
  );
  const profileAfterReport = await call("/api/sellers/" + seller.id);
  check(
    "Upheld report lowers seller trust",
    resolved.status === 200 &&
      profileAfterReport.status === 200 &&
      profileAfterReport.body.seller.upheldReports === 1 &&
      near(profileAfterReport.body.seller.trustScore, 30.5),
  );

  const missedPickup = await call(
    "/api/disputes/no-shows",
    {
      method: "POST",
      body: JSON.stringify({
        studentId: seller.id,
        orderRef: "CHECK-SELLER-MISSED-1",
      }),
    },
    buyerCookie,
  );
  const profileAfterMissed = await call("/api/sellers/" + seller.id);
  check(
    "Recorded missed pickup lowers seller trust using its weight",
    missedPickup.status === 201 &&
      profileAfterMissed.status === 200 &&
      profileAfterMissed.body.seller.missedPickups === 1 &&
      near(profileAfterMissed.body.seller.trustScore, 28),
  );

  // Returned rental rating.
  const rentalOffer = await call(
    "/api/faria/rentals",
    {
      method: "POST",
      body: JSON.stringify({
        bookTitle: "Check Rental Book",
        courseCode: "CSE471",
        rentalDays: 7,
        rentalFee: 100,
        depositAmount: 300,
      }),
    },
    sellerCookie,
  );
  const rental = rentalOffer.body.rental;
  const rented = await call(
    "/api/faria/rentals/" + rental.id + "/rent",
    { method: "POST", body: JSON.stringify({}) },
    buyerCookie,
  );
  const returned = await call(
    "/api/faria/rentals/" + rental.id + "/confirm-return",
    { method: "PATCH", body: JSON.stringify({}) },
    sellerCookie,
  );
  check(
    "Rental can be offered, rented and returned",
    rentalOffer.status === 201 &&
      rented.status === 200 &&
      returned.status === 200 &&
      returned.body.rental.status === "RETURNED",
  );

  const rentalRating = await call(
    "/api/ratings",
    {
      method: "POST",
      body: JSON.stringify({
        orderType: "RENTAL",
        orderId: rental.id,
        stars: 5,
        comment: "Returned on time.",
      }),
    },
    buyerCookie,
  );
  check(
    "Renter rates returned rental and trust uses both ratings",
    rentalRating.status === 201 &&
      near(rentalRating.body.sellerTrust.averageRating, 3) &&
      rentalRating.body.sellerTrust.ratingCount === 2 &&
      near(rentalRating.body.sellerTrust.trustScore, 53),
  );

  const duplicateRental = await call(
    "/api/ratings",
    {
      method: "POST",
      body: JSON.stringify({ orderType: "RENTAL", orderId: rental.id, stars: 4 }),
    },
    buyerCookie,
  );
  const unsupportedType = await call(
    "/api/ratings",
    {
      method: "POST",
      body: JSON.stringify({ orderType: "SWAP", orderId: rental.id, stars: 4 }),
    },
    buyerCookie,
  );
  const strangerRentalRating = await call(
    "/api/ratings",
    {
      method: "POST",
      body: JSON.stringify({ orderType: "RENTAL", orderId: rental.id, stars: 4 }),
    },
    repACookie,
  );
  check(
    "Rental rating blocks duplicates, bad types and other users",
    duplicateRental.status === 409 &&
      unsupportedType.status === 400 &&
      strangerRentalRating.status === 404,
  );

  const rentalsList = await call("/api/faria/rentals");
  const rentalRow = (rentalsList.body.rentals || []).find((item) => item.id === rental.id);
  check(
    "Rentals list shows the saved rental rating and owner trust",
    rentalsList.status === 200 &&
      rentalRow &&
      rentalRow.rating &&
      rentalRow.rating.stars === 5 &&
      near(rentalRow.owner.trustScore, 53) &&
      near(rentalRow.owner.averageRating, 3),
  );

  const profileAfterRental = await call("/api/sellers/" + seller.id);
  check(
    "Seller profile combines food and rental reviews",
    profileAfterRental.status === 200 &&
      profileAfterRental.body.seller.ratingCount === 2 &&
      profileAfterRental.body.seller.averageRating === 3 &&
      profileAfterRental.body.seller.completedOrders === 2 &&
      near(profileAfterRental.body.seller.trustScore, 53) &&
      profileAfterRental.body.ratings.length === 2,
  );

  // Change weights and threshold, then check admin monitor.
  const ratingOnly = await call(
    "/api/admin/settings",
    {
      method: "PATCH",
      body: JSON.stringify(
        settingsPayload(settingsSource, {
          ...baseTrust,
          trustWeightRating: 100,
          trustWeightCompleted: 0,
          trustWeightReports: 0,
          trustWeightMissed: 0,
        }),
      ),
    },
    adminCookie,
  );
  const trustOverview1 = await call("/api/admin/trust", {}, adminCookie);
  const sellerTrust1 = (trustOverview1.body.sellers || []).find(
    (item) => item.id === seller.id,
  );
  check(
    "Admin weight change recalculates every seller trust score",
    ratingOnly.status === 200 &&
      trustOverview1.status === 200 &&
      sellerTrust1 &&
      near(sellerTrust1.trustScore, 60) &&
      sellerTrust1.belowThreshold === false &&
      trustOverview1.body.alerts.length >= 1,
  );

  const raisedThreshold = await call(
    "/api/admin/settings",
    {
      method: "PATCH",
      body: JSON.stringify(
        settingsPayload(settingsSource, {
          ...baseTrust,
          trustWeightRating: 100,
          trustWeightCompleted: 0,
          trustWeightReports: 0,
          trustWeightMissed: 0,
          trustAlertThreshold: 70,
        }),
      ),
    },
    adminCookie,
  );
  const trustOverview2 = await call("/api/admin/trust", {}, adminCookie);
  const sellerTrust2 = (trustOverview2.body.sellers || []).find(
    (item) => item.id === seller.id,
  );
  check(
    "Admin threshold change flags seller below threshold",
    raisedThreshold.status === 200 &&
      sellerTrust2 &&
      near(sellerTrust2.trustScore, 60) &&
      sellerTrust2.belowThreshold === true &&
      sellerTrust2.threshold === 70,
  );

  // Restore weights before fair checks so trust is back to its weighted form.
  await call(
    "/api/admin/settings",
    {
      method: "PATCH",
      body: JSON.stringify(settingsPayload(settingsSource, baseTrust)),
    },
    adminCookie,
  );

  // ---------- Fair setup, club reps, booking calendar ----------

  const clubApprovalByUser = await call(
    "/api/admin/club-reps/" + repA.id,
    {
      method: "PATCH",
      body: JSON.stringify({ approved: true, clubName: "Robotics Club" }),
    },
    repACookie,
  );
  check("Non-admin cannot approve club representatives", clubApprovalByUser.status === 403);

  const unapprovedApplyFair = await call(
    "/api/fairs/1/applications",
    {
      method: "POST",
      body: JSON.stringify({ requestedStalls: 1 }),
    },
    repCCookie,
  );
  check(
    "Unapproved user cannot apply for a stall",
    unapprovedApplyFair.status === 403 && unapprovedApplyFair.body.error.includes("approved"),
  );

  async function approveRep(userId, clubName) {
    return call(
      "/api/admin/club-reps/" + userId,
      {
        method: "PATCH",
        body: JSON.stringify({ approved: true, clubName }),
      },
      adminCookie,
    );
  }

  const approvals = await Promise.all([
    approveRep(repA.id, "Robotics Club"),
    approveRep(repA2.id, "Robotics Club"),
    approveRep(repB.id, "Art Club"),
    approveRep(repC.id, "Music Club"),
    approveRep(repD.id, "Chess Club"),
    approveRep(buyer.id, "Drama Club"),
  ]);
  check(
    "Admin approves club representatives",
    approvals.every(
      (item) =>
        item.status === 200 &&
        item.body.user.clubRepApproved === true &&
        item.body.user.clubName.length > 1,
    ),
  );

  const fairDate1 = isoDate(30);
  const fairDate2 = isoDate(31);
  const fairDate3 = isoDate(32);
  const fairDate4 = isoDate(33);
  const fairDate5 = isoDate(34);
  const stamp = now.toString().slice(-5);

  const nonAdminFair = await call(
    "/api/fairs",
    {
      method: "POST",
      body: JSON.stringify({
        name: "Bad Fair " + stamp,
        location: "Hall",
        date: fairDate1,
        totalStalls: 2,
        perClubLimit: 1,
      }),
    },
    sellerCookie,
  );
  const pastFair = await call(
    "/api/fairs",
    {
      method: "POST",
      body: JSON.stringify({
        name: "Past Fair " + stamp,
        location: "Hall",
        date: isoDate(-1),
        totalStalls: 2,
        perClubLimit: 1,
      }),
    },
    adminCookie,
  );
  const badLimitFair = await call(
    "/api/fairs",
    {
      method: "POST",
      body: JSON.stringify({
        name: "Bad Limit " + stamp,
        location: "Hall",
        date: fairDate1,
        totalStalls: 2,
        perClubLimit: 3,
      }),
    },
    adminCookie,
  );
  check(
    "Fair creation requires admin and valid date/limits",
    nonAdminFair.status === 403 &&
      pastFair.status === 400 &&
      badLimitFair.status === 400,
  );

  async function createFair(name, date, totalStalls, perClubLimit) {
    return call(
      "/api/fairs",
      {
        method: "POST",
        body: JSON.stringify({
          name: name + " " + stamp,
          location: "Campus Courtyard",
          date,
          totalStalls,
          perClubLimit,
        }),
      },
      adminCookie,
    );
  }

  const [fairA, fairB, fairC, fairEarlier, fairLater] = await Promise.all([
    createFair("Fair A", fairDate1, 4, 2),
    createFair("Fair B", fairDate2, 3, 2),
    createFair("Fair C", fairDate1, 3, 2),
    createFair("Fair Earlier", fairDate4, 2, 2),
    createFair("Fair Later", fairDate5, 2, 2),
  ]);
  check(
    "Admin creates fairs with dates, locations, stalls and club limit",
    [fairA, fairB, fairC, fairEarlier, fairLater].every(
      (item) =>
        item.status === 201 &&
        item.body.fair.totalStalls >= 1 &&
        item.body.fair.perClubLimit >= 1,
    ),
  );
  const fairAId = fairA.body.fair.id;
  const fairBId = fairB.body.fair.id;
  const fairCId = fairC.body.fair.id;
  const fairEarlierId = fairEarlier.body.fair.id;
  const fairLaterId = fairLater.body.fair.id;

  const appA = await call(
    "/api/fairs/" + fairAId + "/applications",
    {
      method: "POST",
      body: JSON.stringify({ requestedStalls: 2 }),
    },
    repACookie,
  );
  check(
    "Approved rep applies for stalls",
    appA.status === 201 &&
      appA.body.application.status === "PENDING" &&
      appA.body.application.priorStalls === 0,
  );

  const overlap = await call(
    "/api/fairs/" + fairCId + "/applications",
    {
      method: "POST",
      body: JSON.stringify({ requestedStalls: 1 }),
    },
    repACookie,
  );
  check("Overlapping same-date application is rejected", overlap.status === 409);

  const duplicateClubFair = await call(
    "/api/fairs/" + fairAId + "/applications",
    {
      method: "POST",
      body: JSON.stringify({ requestedStalls: 1 }),
    },
    repACookie,
  );
  const sameClubOtherRep = await call(
    "/api/fairs/" + fairAId + "/applications",
    {
      method: "POST",
      body: JSON.stringify({ requestedStalls: 1 }),
    },
    repA2Cookie,
  );
  check(
    "Same club/representative cannot apply twice to one fair",
    duplicateClubFair.status === 409 && sameClubOtherRep.status === 409,
  );

  const aboveClubCap = await call(
    "/api/fairs/" + fairAId + "/applications",
    {
      method: "POST",
      body: JSON.stringify({ requestedStalls: 3 }),
    },
    repBCookie,
  );
  check("Application above per-club stall limit is rejected", aboveClubCap.status === 400);

  const zeroStalls = await call(
    "/api/fairs/" + fairAId + "/applications",
    {
      method: "POST",
      body: JSON.stringify({ requestedStalls: 0 }),
    },
    buyerCookie,
  );
  check("Zero requested stalls is rejected", zeroStalls.status === 400);

  const appB = await call(
    "/api/fairs/" + fairAId + "/applications",
    {
      method: "POST",
      body: JSON.stringify({ requestedStalls: 2 }),
    },
    repBCookie,
  );
  const appDrama = await call(
    "/api/fairs/" + fairAId + "/applications",
    {
      method: "POST",
      body: JSON.stringify({ requestedStalls: 1 }),
    },
    buyerCookie,
  );
  check(
    "Other approved clubs apply within limits",
    appB.status === 201 && appDrama.status === 201,
  );
  const appAId = appA.body.application.id;
  const appBId = appB.body.application.id;
  const appDramaId = appDrama.body.application.id;

  const approveA = await call(
    "/api/fairs/applications/" + appAId + "/approve",
    {
      method: "PATCH",
      body: JSON.stringify({ note: "Looks good." }),
    },
    adminCookie,
  );
  check(
    "Admin approval creates stall codes and approves application",
    approveA.status === 200 &&
      approveA.body.application.status === "APPROVED" &&
      approveA.body.stallCodes.length === 2,
  );

  const leaderboardAfterA = await call("/api/fairs/leaderboard");
  const codesOnBoard = (leaderboardAfterA.body.leaderboard || []).filter((row) =>
    approveA.body.stallCodes.includes(row.stallCode),
  );
  check(
    "Approved booking stalls appear on the live fair leaderboard",
    leaderboardAfterA.status === 200 &&
      codesOnBoard.length === 2 &&
      codesOnBoard.every(
        (row) =>
          row.clubName === "Robotics Club" &&
          row.fairName.includes("Fair A") &&
          row.representative === repA.name,
      ),
  );

  const repANotifications = await call(
    "/api/fairs/notifications/mine",
    {},
    repACookie,
  );
  check(
    "Applicant receives approval notification",
    repANotifications.status === 200 &&
      repANotifications.body.notifications.some(
        (note) =>
          note.subject.includes("approved") &&
          note.body.includes("Fair A") &&
          note.body.includes(approveA.body.stallCodes[0]),
      ),
  );

  const approveB = await call(
    "/api/fairs/applications/" + appBId + "/approve",
    { method: "PATCH", body: JSON.stringify({ note: "Approved." }) },
    adminCookie,
  );
  check(
    "Second club approval fills the fair capacity",
    approveB.status === 200 &&
      approveB.body.application.status === "APPROVED" &&
      approveB.body.stallCodes.length === 2,
  );

  const overCapacity = await call(
    "/api/fairs/applications/" + appDramaId + "/approve",
    { method: "PATCH", body: JSON.stringify({ note: "Try anyway" }) },
    adminCookie,
  );
  const fairADetailAdmin = await call(
    "/api/fairs/" + fairAId,
    {},
    adminCookie,
  );
  const dramaAfterFailedApproval = (fairADetailAdmin.body.fair.applications || []).find(
    (item) => item.id === appDramaId,
  );
  check(
    "Approval beyond total fair stalls is rejected",
    overCapacity.status === 400 &&
      overCapacity.body.error.includes("Not enough stalls") &&
      dramaAfterFailedApproval &&
      dramaAfterFailedApproval.status === "PENDING",
  );

  const rejectDrama = await call(
    "/api/fairs/applications/" + appDramaId + "/reject",
    {
      method: "PATCH",
      body: JSON.stringify({ note: "Fair is full now." }),
    },
    adminCookie,
  );
  const buyerNotifications = await call(
    "/api/fairs/notifications/mine",
    {},
    buyerCookie,
  );
  check(
    "Admin rejection notifies the applicant",
    rejectDrama.status === 200 &&
      rejectDrama.body.application.status === "REJECTED" &&
      buyerNotifications.status === 200 &&
      buyerNotifications.body.notifications.some(
        (note) =>
          note.subject.includes("rejected") &&
          note.body.includes("Fair is full now."),
      ),
  );

  const publicFairs = await call("/api/fairs");
  const fairARow = findFair(publicFairs.body.fairs || [], fairAId);
  const publicFairsOk =
    publicFairs.status === 200 &&
    fairARow &&
    fairARow.approvedStalls === 4 &&
    fairARow.remainingStalls === 0 &&
    fairARow.pendingCount === 0;
  check(
    "Booking calendar shows approved/remaining stalls and pending count",
    publicFairsOk,
    publicFairsOk ? undefined : JSON.stringify({ status: publicFairs.status, fairARow }),
  );

  const repBView = await call("/api/fairs/" + fairAId, {}, repBCookie);
  check(
    "Fair details hide other clubs' applications from representatives",
    repBView.status === 200 &&
      repBView.body.fair.applications.length === 0 &&
      repBView.body.myApplication &&
      repBView.body.myApplication.clubName === "Art Club" &&
      !JSON.stringify(repBView.body.fair.applications).includes(tempEmails[3]),
  );

  const adminView = await call("/api/fairs/" + fairAId, {}, adminCookie);
  check(
    "Admin fair details include all applications with decision status",
    adminView.status === 200 &&
      adminView.body.fair.applications.length === 3 &&
      adminView.body.fair.applications.every(
        (item) => item.status === "APPROVED" || item.status === "REJECTED",
      ),
  );

  // Priority allocation: Music has 0 earlier stalls, Robotics has 2 (Fair A).
  const appRoboticsB = await call(
    "/api/fairs/" + fairBId + "/applications",
    { method: "POST", body: JSON.stringify({ requestedStalls: 2 }) },
    repACookie,
  );
  const appMusicB = await call(
    "/api/fairs/" + fairBId + "/applications",
    { method: "POST", body: JSON.stringify({ requestedStalls: 2 }) },
    repCCookie,
  );
  check(
    "Earlier-fair approved stalls are recorded on a later application",
    appRoboticsB.status === 201 &&
      appRoboticsB.body.application.priorStalls === 2 &&
      appMusicB.status === 201 &&
      appMusicB.body.application.priorStalls === 0,
  );

  const autoAllocateB = await call(
    "/api/fairs/" + fairBId + "/auto-allocate",
    { method: "POST", body: JSON.stringify({}) },
    adminCookie,
  );
  check(
    "Auto-allocation prioritizes club with fewer stalls in earlier fairs",
    autoAllocateB.status === 200 &&
      autoAllocateB.body.approved === 1 &&
      autoAllocateB.body.rejected === 1 &&
      autoAllocateB.body.results[0].clubName === "Music Club" &&
      autoAllocateB.body.results[0].status === "APPROVED" &&
      autoAllocateB.body.results[0].stallCodes.length === 2 &&
      autoAllocateB.body.results[1].clubName === "Robotics Club" &&
      autoAllocateB.body.results[1].status === "REJECTED",
  );

  const leaderboardAfterB = await call("/api/fairs/leaderboard");
  const musicOnBoard = (leaderboardAfterB.body.leaderboard || []).filter((row) =>
    autoAllocateB.body.results[0].stallCodes.includes(row.stallCode),
  );
  const musicNotifications = await call(
    "/api/fairs/notifications/mine",
    {},
    repCCookie,
  );
  const roboticsNotifications = await call(
    "/api/fairs/notifications/mine",
    {},
    repACookie,
  );
  check(
    "Auto-allocation creates stalls and sends approval/rejection notices",
    leaderboardAfterB.status === 200 &&
      musicOnBoard.length === 2 &&
      musicOnBoard.every((row) => row.clubName === "Music Club") &&
      musicNotifications.body.notifications.some(
        (note) => note.subject.includes("approved") && note.body.includes("Fair B"),
      ) &&
      roboticsNotifications.body.notifications.some(
        (note) => note.subject.includes("rejected") && note.body.includes("higher-priority"),
      ),
  );

  // Priority uses live earlier-fair totals, even when an earlier fair is
  // approved after the later-fair applications were submitted.
  const appDramaLater = await call(
    "/api/fairs/" + fairLaterId + "/applications",
    { method: "POST", body: JSON.stringify({ requestedStalls: 2 }) },
    buyerCookie,
  );
  const appChessLater = await call(
    "/api/fairs/" + fairLaterId + "/applications",
    { method: "POST", body: JSON.stringify({ requestedStalls: 2 }) },
    repDCookie,
  );
  const appDramaEarlier = await call(
    "/api/fairs/" + fairEarlierId + "/applications",
    { method: "POST", body: JSON.stringify({ requestedStalls: 2 }) },
    buyerCookie,
  );
  const approveDramaEarlier = await call(
    "/api/fairs/applications/" +
      (appDramaEarlier.body.application && appDramaEarlier.body.application.id) +
      "/approve",
    { method: "PATCH", body: JSON.stringify({ note: "Earlier fair approval." }) },
    adminCookie,
  );
  const laterBeforeAllocate = await call(
    "/api/fairs/" + fairLaterId,
    {},
    adminCookie,
  );
  const dramaLaterBefore = (laterBeforeAllocate.body.fair.applications || []).find(
    (item) => item.rep && item.rep.id === buyer.id,
  );
  const autoAllocateLater = await call(
    "/api/fairs/" + fairLaterId + "/auto-allocate",
    { method: "POST", body: JSON.stringify({}) },
    adminCookie,
  );
  check(
    "Priority recalculates earlier stalls after a late approval",
    appDramaLater.status === 201 &&
      appChessLater.status === 201 &&
      appDramaEarlier.status === 201 &&
      approveDramaEarlier.status === 200 &&
      dramaLaterBefore &&
      dramaLaterBefore.priorStalls === 2 &&
      autoAllocateLater.status === 200 &&
      autoAllocateLater.body.results[0].clubName === "Chess Club" &&
      autoAllocateLater.body.results[0].status === "APPROVED" &&
      autoAllocateLater.body.results[1].clubName === "Drama Club" &&
      autoAllocateLater.body.results[1].status === "REJECTED",
  );

  // Concurrent approvals must not oversubscribe a fair.
  const fairRace = await createFair("Fair Race", isoDate(35), 1, 1);
  const raceFairId = fairRace.body.fair && fairRace.body.fair.id;
  const raceAppMusic = await call(
    "/api/fairs/" + raceFairId + "/applications",
    { method: "POST", body: JSON.stringify({ requestedStalls: 1 }) },
    repCCookie,
  );
  const raceAppChess = await call(
    "/api/fairs/" + raceFairId + "/applications",
    { method: "POST", body: JSON.stringify({ requestedStalls: 1 }) },
    repDCookie,
  );
  const [raceApproval1, raceApproval2] = await Promise.all([
    call(
      "/api/fairs/applications/" +
        (raceAppMusic.body.application && raceAppMusic.body.application.id) +
        "/approve",
      { method: "PATCH", body: JSON.stringify({}) },
      adminCookie,
    ),
    call(
      "/api/fairs/applications/" +
        (raceAppChess.body.application && raceAppChess.body.application.id) +
        "/approve",
      { method: "PATCH", body: JSON.stringify({}) },
      adminCookie,
    ),
  ]);
  const raceStatuses = [raceApproval1.status, raceApproval2.status].sort();
  const fairsAfterRace = await call("/api/fairs");
  const raceRow = findFair(fairsAfterRace.body.fairs || [], raceFairId);
  check(
    "Concurrent approvals never exceed fair capacity",
    fairRace.status === 201 &&
      raceAppMusic.status === 201 &&
      raceAppChess.status === 201 &&
      raceStatuses[0] === 200 &&
      raceStatuses[1] === 400 &&
      raceRow &&
      raceRow.approvedStalls === 1 &&
      raceRow.remainingStalls === 0,
    raceStatuses[0] === 200 && raceStatuses[1] === 400 && raceRow
      ? undefined
      : JSON.stringify({ raceStatuses, raceRow }),
  );

  // Two representatives of the same club applying at the same time must not
  // both get through.
  const fairClubRace = await createFair("Fair Club Race", isoDate(36), 2, 2);
  const clubRaceFairId = fairClubRace.body.fair && fairClubRace.body.fair.id;
  const [clubRaceA, clubRaceA2] = await Promise.all([
    call(
      "/api/fairs/" + clubRaceFairId + "/applications",
      { method: "POST", body: JSON.stringify({ requestedStalls: 1 }) },
      repACookie,
    ),
    call(
      "/api/fairs/" + clubRaceFairId + "/applications",
      { method: "POST", body: JSON.stringify({ requestedStalls: 1 }) },
      repA2Cookie,
    ),
  ]);
  const clubRaceClubStatuses = [clubRaceA.status, clubRaceA2.status].sort();
  const clubRaceDetail = await call(
    "/api/fairs/" + clubRaceFairId,
    {},
    adminCookie,
  );
  check(
    "Concurrent same-club applications only create one booking",
    fairClubRace.status === 201 &&
      clubRaceClubStatuses[0] === 201 &&
      clubRaceClubStatuses[1] === 409 &&
      clubRaceDetail.status === 200 &&
      clubRaceDetail.body.fair.applications.length === 1,
    clubRaceClubStatuses[0] === 201 && clubRaceClubStatuses[1] === 409
      ? undefined
      : JSON.stringify({
          clubRaceClubStatuses,
          applications:
            clubRaceDetail.body.fair &&
            clubRaceDetail.body.fair.applications &&
            clubRaceDetail.body.fair.applications.length,
        }),
  );

  // ---------- Pages and scripts ----------

  const bookingPage = await call("/fairs/bookings");
  const profilePage = await call("/sellers/" + seller.id);
  const portalPage = await call("/portal");
  const adminPage = await call("/admin/settings");
  const myOrdersScript = await call("/my-orders.js");
  const fairScript = await call("/fair-bookings.js");

  check(
    "Booking calendar, seller profile and admin pages load",
    bookingPage.status === 200 &&
      String(bookingPage.body).includes("fair-bookings.js") &&
      profilePage.status === 200 &&
      String(profilePage.body).includes("seller-profile.js") &&
      adminPage.status === 200 &&
      String(adminPage.body).includes("Seller trust monitor") &&
      String(adminPage.body).includes("trustWeightRating") &&
      String(adminPage.body).includes("trustAlertThreshold"),
  );
  check(
    "Portal links to fair bookings and trust settings",
    portalPage.status === 200 &&
      String(portalPage.body).includes('href="/fairs/bookings"') &&
      String(portalPage.body).includes('href="/admin/settings"') &&
      String(portalPage.body).includes("/fairs/leaderboard"),
  );
  check(
    "Frontend scripts include rating form and booking controls",
    myOrdersScript.status === 200 &&
      String(myOrdersScript.body).includes("rating-form") &&
      fairScript.status === 200 &&
      String(fairScript.body).includes("auto-allocate") &&
      String(fairScript.body).includes("apply-form"),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await cleanupTempData();
      await restoreSnapshots();
    } catch (error) {
      console.error("Cleanup failed:", error);
      process.exitCode = 1;
    }
    await prisma.$disconnect();

    const failed = results.filter((item) => !item.passed).length;
    console.log("");
    console.log(
      failed === 0
        ? "All " + results.length + " checks passed. Test data was removed."
        : failed + " of " + results.length + " checks failed.",
    );
    if (failed > 0) process.exitCode = 1;
  });
