// Quick end-to-end check for Faria's two backend features.
//
// It creates three temporary accounts, exercises the stall and dispute APIs,
// prints PASS/FAIL for each step, and deletes everything it created.
//
// Run it while the dev server is up:
//   npm run check:faria

const bcrypt = require("bcryptjs");
const prisma = require("../db");

const base = process.env.BASE_URL || "http://localhost:3000";
const tempEmails = [
  "check-seller@local.test",
  "check-buyer@local.test",
  "check-admin@local.test",
];

const results = [];

function check(label, passed, detail) {
  results.push({ label, passed, detail });
  console.log((passed ? "PASS  " : "FAIL  ") + label + (detail ? "  (" + detail + ")" : ""));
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
  return {
    status: res.status,
    body,
    cookie: (typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [res.headers.get("set-cookie") || ""]
    )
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

async function cleanup() {
  const users = await prisma.user.findMany({
    where: { email: { in: tempEmails } },
    select: { id: true },
  });
  const ids = users.map((user) => user.id);
  if (ids.length === 0) return;

  await prisma.disputeReport.deleteMany({
    where: { OR: [{ reporterId: { in: ids } }, { sellerId: { in: ids } }] },
  });
  await prisma.noShowLog.deleteMany({ where: { studentId: { in: ids } } });
  await prisma.notificationLog.deleteMany({ where: { userId: { in: ids } } });
  await prisma.fairStall.deleteMany({ where: { repId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

async function makeUser(email, name, role) {
  const passwordHash = await bcrypt.hash("test1234", 10);
  return prisma.user.create({ data: { name, email, passwordHash, role } });
}

async function main() {
  // 1. Is the server up?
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

  await cleanup();

  const seller = await makeUser(tempEmails[0], "Check Seller", "SELLER");
  const buyer = await makeUser(tempEmails[1], "Check Buyer", "STUDENT");
  await makeUser(tempEmails[2], "Check Admin", "ADMIN");

  const sellerCookie = await login(tempEmails[0], "test1234");
  const buyerCookie = await login(tempEmails[1], "test1234");
  const adminCookie = await login(tempEmails[2], "test1234");

  check("Three test accounts can log in", Boolean(sellerCookie && buyerCookie && adminCookie));

  // 2. Stall leaderboard
  const stallCode = "CHK" + Date.now().toString().slice(-6);
  const createdStall = await call(
    "/api/fairs/stalls",
    {
      method: "POST",
      body: JSON.stringify({ fairName: "Check Fair", clubName: "Check Club", stallCode }),
    },
    sellerCookie
  );
  check("Create a stall", createdStall.status === 201);

  const stallId = createdStall.body.stall && createdStall.body.stall.id;

  const duplicate = await call(
    "/api/fairs/stalls",
    {
      method: "POST",
      body: JSON.stringify({ clubName: "Other Club", stallCode }),
    },
    sellerCookie
  );
  check("Duplicate stall code is rejected", duplicate.status === 409);

  const sale = await call(
    "/api/fairs/stalls/" + stallId + "/sales",
    {
      method: "POST",
      body: JSON.stringify({ itemName: "Cold Coffee", quantity: 3, unitPrice: 80 }),
    },
    sellerCookie
  );
  check("Record a sale (3 x 80 = 240)", sale.status === 201 && sale.body.sale.totalAmount === 240);

  const otherSale = await call(
    "/api/fairs/stalls/" + stallId + "/sales",
    {
      method: "POST",
      body: JSON.stringify({ itemName: "Cold Coffee", quantity: 1, unitPrice: 80 }),
    },
    buyerCookie
  );
  check("Another user cannot record a sale", otherSale.status === 403);

  const leaderboard = await call("/api/fairs/leaderboard");
  const row = (leaderboard.body.leaderboard || []).find((item) => item.stallId === stallId);
  check(
    "Leaderboard calculates 5% fee (240 -> 12 -> 228)",
    leaderboard.status === 200 && row && row.grossSales === 240 && row.platformFee === 12 && row.netPayout === 228
  );

  const payout = await call(
    "/api/fairs/stalls/" + stallId + "/payout-report",
    {},
    sellerCookie
  );
  check("Payout report works", payout.status === 200 && payout.body.report.netAmount === 228);

  // 3. Disputes
  const pickupAt = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  async function fileReport(ref) {
    return call(
      "/api/disputes/reports",
      {
        method: "POST",
        body: JSON.stringify({
          orderRef: ref,
          orderType: "FOOD",
          orderAmount: 300,
          sellerId: seller.id,
          reason: "SPOILED_FOOD",
          description: "The food was spoiled when I opened the box.",
          pickupAt,
        }),
      },
      buyerCookie
    );
  }

  const report1 = await fileReport("CHK-1");
  const reportId = report1.body.report && report1.body.report.id;
  check("File a report within 24h", report1.status === 201);

  const expired = await call(
    "/api/disputes/reports",
    {
      method: "POST",
      body: JSON.stringify({
        orderRef: "CHK-OLD",
        sellerId: seller.id,
        reason: "WRONG_ITEM",
        description: "This order was wrong and very late.",
        pickupAt: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
      }),
    },
    buyerCookie
  );
  check("Report after 24h is rejected", expired.status === 400);

  const anonymous = await call("/api/disputes/reports", {
    method: "POST",
    body: JSON.stringify({ orderRef: "CHK-ANON" }),
  });
  check("Anonymous report is rejected", anonymous.status === 401);

  const reply = await call(
    "/api/disputes/reports/" + reportId + "/reply",
    { method: "PATCH", body: JSON.stringify({ sellerReply: "Please share a photo of the box." }) },
    sellerCookie
  );
  check("Seller can reply", reply.status === 200);

  const studentResolve = await call(
    "/api/disputes/reports/" + reportId + "/resolve",
    { method: "PATCH", body: JSON.stringify({ decision: "REJECTED" }) },
    buyerCookie
  );
  check("Student cannot resolve a dispute", studentResolve.status === 403);

  const report2 = await fileReport("CHK-2");
  const report3 = await fileReport("CHK-3");

  await call(
    "/api/disputes/reports/" + reportId + "/resolve",
    { method: "PATCH", body: JSON.stringify({ decision: "UPHELD_WARN" }) },
    adminCookie
  );
  await call(
    "/api/disputes/reports/" + report2.body.report.id + "/resolve",
    { method: "PATCH", body: JSON.stringify({ decision: "UPHELD_REFUND" }) },
    adminCookie
  );
  const third = await call(
    "/api/disputes/reports/" + report3.body.report.id + "/resolve",
    { method: "PATCH", body: JSON.stringify({ decision: "UPHELD_WARN" }) },
    adminCookie
  );
  check("3 upheld reports auto-suspend the seller", third.body.autoSuspended === true);

  const noShow1 = await call(
    "/api/disputes/no-shows",
    { method: "POST", body: JSON.stringify({ studentId: buyer.id, orderRef: "NS-1" }) },
    sellerCookie
  );
  await call(
    "/api/disputes/no-shows",
    { method: "POST", body: JSON.stringify({ studentId: buyer.id, orderRef: "NS-2" }) },
    sellerCookie
  );
  const noShow3 = await call(
    "/api/disputes/no-shows",
    { method: "POST", body: JSON.stringify({ studentId: buyer.id, orderRef: "NS-3" }) },
    sellerCookie
  );
  check(
    "3 missed pickups auto-block the buyer",
    noShow1.status === 201 && noShow3.body.autoBlocked === true && Boolean(noShow3.body.student.blockedUntil)
  );

  const adminOverview = await call("/api/disputes/overview", {}, adminCookie);
  check(
    "Admin overview shows reports and restricted users",
    adminOverview.status === 200 &&
      adminOverview.body.reports.length === 3 &&
      adminOverview.body.restrictedUsers.length === 2
  );

  const unblock = await call(
    "/api/disputes/users/" + seller.id + "/unblock",
    { method: "PATCH" },
    adminCookie
  );
  check(
    "Admin can unblock a suspended seller",
    unblock.status === 200 && unblock.body.user.isSuspended === false
  );

  // 4. Pages + existing features
  const leaderboardPage = await fetch(base + "/fairs/leaderboard");
  const leaderboardHtml = await leaderboardPage.text();
  check(
    "Stall leaderboard page loads",
    leaderboardPage.status === 200 &&
      leaderboardHtml.includes("Live Club Fair Leaderboard")
  );

  const disputesPage = await fetch(base + "/disputes");
  const disputesHtml = await disputesPage.text();
  check(
    "Disputes page loads",
    disputesPage.status === 200 &&
      disputesHtml.includes("Report an Order Problem")
  );

  const portal = await fetch(base + "/portal");
  const portalHtml = await portal.text();
  check(
    "Portal links to both new pages",
    portal.status === 200 &&
      portalHtml.includes('href="/fairs/leaderboard"') &&
      portalHtml.includes('href="/disputes"')
  );

  const books = await call("/api/books");
  const settings = await call("/api/settings");
  check("Existing books API still works", books.status === 200);
  check("Existing settings API still works", settings.status === 200);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await cleanup();
    await prisma.$disconnect();

    const failed = results.filter((item) => !item.passed).length;
    console.log("");
    console.log(
      failed === 0
        ? "All " + results.length + " checks passed. Test data was removed."
        : failed + " of " + results.length + " checks failed."
    );
    if (failed > 0) process.exitCode = 1;
  });
