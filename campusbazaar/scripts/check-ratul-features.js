// End-to-end acceptance checker for Ratul's four features:
//   1. Notifications & bell deduplication
//   2. Book Search, Wishlist alerts, Atomic Reserve & Need Board
//   3. Payment Tracker, Escrow/Cash flows, Split Adjustments, Immutability & CSV
//   4. Admin Dashboard & Extended Platform Settings
//
// Run while the dev server is running on port 3000:
//   npm run check:ratul

require("dotenv").config();

const bcrypt = require("bcryptjs");
const prisma = require("../db");
const { notifyWishlistMatchesForBook } = require("../lib/wishlist");

const base = process.env.BASE_URL || "http://localhost:3000";
const tempEmails = [
  "ratul-check-seller@local.test",
  "ratul-check-buyer1@local.test",
  "ratul-check-buyer2@local.test",
  "ratul-check-admin@local.test",
];

const results = [];
let savedFeeSetting = null;

function check(label, passed, detail) {
  results.push({ label, passed, detail });
  console.log(
    (passed ? "PASS  " : "FAIL  ") +
      label +
      (detail ? "  (" + detail + ")" : "")
  );
}

async function call(path, options = {}, cookie) {
  const headers = { "Content-Type": "application/json" };
  if (cookie) headers.Cookie = cookie;

  const res = await fetch(base + path, { ...options, headers });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch (_err) {
    body = text;
  }
  return {
    status: res.status,
    headers: res.headers,
    body,
    cookie: (res.headers.get("set-cookie") || "").split(";")[0],
  };
}

async function login(email, password) {
  const res = await call("/api/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  return res.status === 200 ? res.cookie : null;
}

async function makeUser(email, name, role) {
  const passwordHash = await bcrypt.hash("test1234", 10);
  return prisma.user.create({ data: { name, email, passwordHash, role } });
}

async function cleanup() {
  if (savedFeeSetting !== null) {
    await prisma.platformSetting
      .update({
        where: { id: 1 },
        data: { platformFeePercent: savedFeeSetting },
      })
      .catch(() => {});
  }

  const users = await prisma.user.findMany({
    where: { email: { in: tempEmails } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  if (ids.length === 0) return;

  await prisma.payment.deleteMany({
    where: {
      OR: [{ payerId: { in: ids } }, { earnerId: { in: ids } }],
      NOT: { adjustmentForId: null },
    },
  });
  await prisma.payment.deleteMany({
    where: { OR: [{ payerId: { in: ids } }, { earnerId: { in: ids } }] },
  });
  await prisma.needReply.deleteMany({ where: { responderId: { in: ids } } });
  await prisma.needRequest.deleteMany({ where: { userId: { in: ids } } });
  await prisma.wishlistItem.deleteMany({ where: { userId: { in: ids } } });
  await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
  await prisma.bookListing.deleteMany({ where: { sellerId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

async function main() {
  let health;
  try {
    health = await call("/api/health");
  } catch (_err) {
    console.log("Server is not reachable at " + base);
    console.log("Start it first:  cd campusbazaar  &&  npm run dev");
    process.exitCode = 1;
    return;
  }
  check("Server health check is ok", health.status === 200);

  await cleanup();

  const currentSettings = await prisma.platformSetting.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
  savedFeeSetting = currentSettings.platformFeePercent;
  await prisma.platformSetting.update({
    where: { id: 1 },
    data: { platformFeePercent: 5 },
  });

  const seller = await makeUser(tempEmails[0], "Ratul Check Seller", "SELLER");
  const buyer1 = await makeUser(tempEmails[1], "Ratul Check Buyer 1", "STUDENT");
  const buyer2 = await makeUser(tempEmails[2], "Ratul Check Buyer 2", "STUDENT");
  await makeUser(tempEmails[3], "Ratul Check Admin", "ADMIN");

  const sellerCookie = await login(tempEmails[0], "test1234");
  const buyer1Cookie = await login(tempEmails[1], "test1234");
  const buyer2Cookie = await login(tempEmails[2], "test1234");
  const adminCookie = await login(tempEmails[3], "test1234");

  check(
    "All test roles can log in",
    Boolean(sellerCookie && buyer1Cookie && buyer2Cookie && adminCookie)
  );

  // 1. Wishlist & Deduplicated Notifications
  const wishRes = await call(
    "/api/wishlist",
    {
      method: "POST",
      body: JSON.stringify({
        keyword: "Algorithms",
        courseCode: "CSE471",
        maxPrice: 600,
      }),
    },
    buyer1Cookie
  );
  check("Student creates a wishlist entry", wishRes.status === 201);

  const bookRes = await call(
    "/api/seller/books",
    {
      method: "POST",
      body: JSON.stringify({
        title: "Introduction to Algorithms",
        itemType: "BOOK",
        courseCode: "CSE471",
        condition: "GOOD",
        pickupPoint: "Library gate",
        originalPrice: 900,
        askingPrice: 500,
        floorPrice: 350,
      }),
    },
    sellerCookie
  );
  const book = bookRes.body.book;
  check("Seller posts a book with pickupPoint", bookRes.status === 201 && Boolean(book));

  // Run matcher a second time directly to prove deduplication
  await notifyWishlistMatchesForBook(book);

  const buyer1Notifs = await call("/api/notifications", {}, buyer1Cookie);
  const wishAlerts = (buyer1Notifs.body.notifications || []).filter(
    (n) => n.category === "WISHLIST_MATCH"
  );
  check(
    "Matching book creates exactly 1 WISHLIST_MATCH alert even when matcher runs twice",
    wishAlerts.length === 1
  );

  const unreadRes = await call("/api/notifications/unread-count", {}, buyer1Cookie);
  check(
    "Unread bell count matches unread alerts",
    unreadRes.status === 200 && unreadRes.body.unreadCount === 1
  );

  // Cross-user notification protection
  const crossNotifRead = await call(
    "/api/notifications/" + wishAlerts[0].id + "/read",
    { method: "PATCH" },
    buyer2Cookie
  );
  check(
    "Student cannot modify another user's notification (403)",
    crossNotifRead.status === 403
  );

  // Extended book search
  const filteredBooks = await call(
    "/api/books?courseCode=CSE471&minPrice=400&maxPrice=550&pickup=Library&sort=price_asc"
  );
  check(
    "Extended GET /api/books filters by price, pickup and sort",
    filteredBooks.status === 200 &&
      (filteredBooks.body.books || []).some((b) => b.id === book.id)
  );

  // 2. Atomic book reservation (prevents double-selling)
  const reserve1 = await call(
    "/api/books/" + book.id + "/reserve",
    { method: "POST" },
    buyer1Cookie
  );
  const reserve2 = await call(
    "/api/books/" + book.id + "/reserve",
    { method: "POST" },
    buyer2Cookie
  );
  check(
    "First buyer reserves book and gets 6-digit code; second buyer is rejected (409)",
    reserve1.status === 200 &&
      /^\d{6}$/.test(reserve1.body.handoverCode) &&
      reserve2.status === 409
  );

  // 3. Payment Tracker & Escrow lifecycle
  const payCreate = await call(
    "/api/payments",
    {
      method: "POST",
      body: JSON.stringify({
        earnerId: seller.id,
        taskType: "TUTORING_HELP",
        taskLabel: "CSE471 lab review",
        amount: 600,
        method: "BKASH",
      }),
    },
    buyer1Cookie
  );
  const payId = payCreate.body.payment && payCreate.body.payment.id;
  check(
    "Create payment snapshots 5% fee (600 -> 30 fee -> 570 net)",
    payCreate.status === 201 &&
      payCreate.body.payment.platformFee === 30 &&
      payCreate.body.payment.netAmount === 570
  );

  // Change platform fee to 10% and verify existing payment is untouched
  const settingsPatch = await call(
    "/api/admin/settings",
    {
      method: "PATCH",
      body: JSON.stringify({ platformFeePercent: 10 }),
    },
    adminCookie
  );
  const payAfterFeeChange = await call("/api/payments/" + payId, {}, buyer1Cookie);
  check(
    "Changing platform fee in settings leaves existing payment unchanged",
    settingsPatch.status === 200 &&
      payAfterFeeChange.body.payment.platformFee === 30 &&
      payAfterFeeChange.body.payment.feeRateSnapshot === 5
  );

  // Restore 5% fee
  await call(
    "/api/admin/settings",
    { method: "PATCH", body: JSON.stringify({ platformFeePercent: 5 }) },
    adminCookie
  );

  // Cross-user payment read blocked
  const crossPayRead = await call("/api/payments/" + payId, {}, buyer2Cookie);
  check(
    "Uninvolved student cannot read another user's payment (403)",
    crossPayRead.status === 403
  );

  // Submit bKash -> Admin Authorize (HELD) -> Early release rejected -> Both confirm -> Release succeeds
  await call(
    "/api/payments/" + payId + "/submit",
    {
      method: "POST",
      body: JSON.stringify({ method: "BKASH", bkashTrxId: "BKS777888" }),
    },
    buyer1Cookie
  );

  const authRes = await call(
    "/api/admin/payments/" + payId + "/authorize",
    { method: "POST" },
    adminCookie
  );
  check(
    "Admin verifies bKash payment into HELD status",
    authRes.status === 200 && authRes.body.payment.status === "HELD"
  );

  const earlyRelease = await call(
    "/api/admin/payments/" + payId + "/release",
    { method: "POST" },
    adminCookie
  );
  check(
    "Admin cannot release payment before both students confirm completion (400)",
    earlyRelease.status === 400
  );

  await call(
    "/api/payments/" + payId + "/confirm-completion",
    { method: "POST" },
    buyer1Cookie
  );
  await call(
    "/api/payments/" + payId + "/confirm-completion",
    { method: "POST" },
    sellerCookie
  );

  const releaseRes = await call(
    "/api/admin/payments/" + payId + "/release",
    { method: "POST" },
    adminCookie
  );
  check(
    "Admin releases payment after both students confirm completion",
    releaseRes.status === 200 &&
      releaseRes.body.payment.status === "RELEASED" &&
      releaseRes.body.payment.isImmutable === true
  );

  // Immutability check
  const editImmutable = await call(
    "/api/payments/" + payId,
    { method: "PATCH", body: JSON.stringify({ notes: "Tamper" }) },
    buyer1Cookie
  );
  check(
    "Released/authorized ledger entry cannot be edited (403)",
    editImmutable.status === 403
  );

  // Dispute & Split -> creates ADJUSTMENT row
  const splitPay = await call(
    "/api/payments",
    {
      method: "POST",
      body: JSON.stringify({
        earnerId: seller.id,
        taskType: "TUTORING_HELP",
        taskLabel: "Split test session",
        amount: 400,
        method: "BKASH",
        bkashTrxId: "BKS400SPLIT",
      }),
    },
    buyer1Cookie
  );
  const splitId = splitPay.body.payment.id;
  await call(
    "/api/admin/payments/" + splitId + "/authorize",
    { method: "POST" },
    adminCookie
  );
  await call(
    "/api/payments/" + splitId + "/dispute",
    { method: "POST", body: JSON.stringify({ reason: "Half completed" }) },
    buyer1Cookie
  );
  const splitRes = await call(
    "/api/admin/payments/" + splitId + "/split",
    { method: "POST", body: JSON.stringify({ earnerPercent: 50 }) },
    adminCookie
  );
  check(
    "Splitting a disputed payment creates a linked negative ADJUSTMENT row",
    splitRes.status === 200 &&
      splitRes.body.adjustment &&
      splitRes.body.adjustment.taskType === "ADJUSTMENT" &&
      splitRes.body.adjustment.adjustmentForId === splitId &&
      splitRes.body.adjustment.amount === -200
  );

  // Summary & CSV export
  const sellerSummary = await call("/api/payments/summary", {}, sellerCookie);
  // Seller earned 570 net from payId + (380 - 190 = 190) net from splitId = 760 netEarnings
  // Plus reserved book created a 500 BDT PENDING payment (net 475 youAreOwed)
  check(
    "Summary totals (youOwe, youAreOwed, netEarnings) are accurate",
    sellerSummary.status === 200 &&
      sellerSummary.body.summary.netEarnings === 760 &&
      sellerSummary.body.summary.youAreOwed === 475
  );

  const csvRes = await call("/api/payments/export.csv", {}, sellerCookie);
  check(
    "CSV statement export returns text/csv with header and rows",
    csvRes.status === 200 &&
      (csvRes.headers.get("content-type") || "").includes("text/csv") &&
      typeof csvRes.body === "string" &&
      csvRes.body.includes("Gross Amount (BDT)")
  );

  // 4. Admin Dashboard & RBAC
  const studentAdminAttempt = await call(
    "/api/admin/dashboard",
    {},
    buyer1Cookie
  );
  check(
    "Student is blocked from admin dashboard API (403)",
    studentAdminAttempt.status === 403
  );

  const adminDash = await call("/api/admin/dashboard", {}, adminCookie);
  check(
    "Admin dashboard returns stats, 6-month analytics, top sellers and categories",
    adminDash.status === 200 &&
      adminDash.body.stats.totalUsers >= 4 &&
      Array.isArray(adminDash.body.monthlyAnalytics) &&
      adminDash.body.monthlyAnalytics.length === 6 &&
      adminDash.body.stats.paymentFeeIncome >= 40
  );

  // 5. HTML pages & bell script check
  const pagesToCheck = [
    "/notifications",
    "/wishlist",
    "/payments",
    "/admin/payments",
    "/admin/dashboard",
    "/portal",
  ];
  for (const p of pagesToCheck) {
    const pageRes = await fetch(base + p);
    const html = await pageRes.text();
    check(
      `Page ${p} loads and includes bell.js`,
      pageRes.status === 200 && html.includes('/bell.js"')
    );
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await cleanup();
    await prisma.$disconnect();

    const failed = results.filter((r) => !r.passed).length;
    console.log("");
    console.log(
      failed === 0
        ? `All ${results.length} checks passed. Temporary test records were cleaned up.`
        : `${failed} of ${results.length} checks failed.`
    );
    if (failed > 0) process.exitCode = 1;
  });
