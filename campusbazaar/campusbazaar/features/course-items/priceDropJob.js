// Feature 1 - weekly price drops + telling the seller about every change.
//
// What already existed: server.js drops prices only when somebody opens a
// book list. That means a listing nobody looks at never drops, and the seller
// is never told. This file adds:
//   1. a background job that drops due prices on its own, and
//   2. one notification per price change (for drops made here AND for drops
//      made by the code in server.js).

const prisma = require("../../db");
const { sendNotice } = require("../shared/helpers");
const { calculateDrops } = require("./priceLogic");

const NOTICE_SUBJECT_PREFIX = "CampusBazaar: price changed";

// ---------- Notifications ----------

// Tells the seller about ONE price change. Safe to call twice for the same
// change: the unique priceChangeId column stops a second notice.
async function sendPriceNotice(listing, change) {
  try {
    await prisma.priceChangeNotice.create({
      data: { priceChangeId: change.id, sellerId: listing.sellerId },
    });
  } catch (error) {
    if (error.code === "P2002") return false; // already told the seller
    throw error;
  }

  const atFloor = change.newPrice <= listing.floorPrice;
  const direction = change.newPrice < change.oldPrice ? "dropped" : "changed";

  const body =
    `Your listing "${listing.title}"` +
    (listing.courseCode ? ` (${listing.courseCode})` : "") +
    ` has ${direction} in price: ${change.oldPrice} BDT -> ${change.newPrice} BDT.` +
    (atFloor
      ? "\nIt has reached your minimum floor price, so it will not drop any further."
      : "") +
    "\nBuyers now see the new price.";

  await sendNotice(listing.sellerId, `${NOTICE_SUBJECT_PREFIX} for "${listing.title}"`, body);
  return true;
}

// Catches price changes that have no notice yet (for example drops made by
// server.js while someone browsed the books page). Looks back 14 days only,
// so old history does not flood sellers the first time this runs.
async function notifyUnsentPriceChanges() {
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

  const recent = await prisma.priceChange.findMany({
    where: { changedAt: { gte: since } },
    include: { bookListing: true },
    orderBy: { id: "asc" },
  });

  if (recent.length === 0) return 0;

  const alreadyTold = await prisma.priceChangeNotice.findMany({
    where: { priceChangeId: { in: recent.map((change) => change.id) } },
    select: { priceChangeId: true },
  });
  const toldIds = new Set(alreadyTold.map((row) => row.priceChangeId));

  let sent = 0;
  for (const change of recent) {
    if (toldIds.has(change.id)) continue;
    if (await sendPriceNotice(change.bookListing, change)) sent++;
  }
  return sent;
}

// ---------- Dropping prices ----------

// Applies every weekly drop that is due for ONE listing, saves the price
// history, and notifies the seller. Returns the updated listing.
async function applyDueDrops(listing, now = new Date()) {
  if (listing.status !== "OPEN" || !listing.nextPriceDropAt) {
    return listing;
  }

  const result = calculateDrops({
    currentPrice: listing.currentPrice,
    floorPrice: listing.floorPrice,
    weeklyDropPercent: listing.weeklyDropPercent,
    nextPriceDropAt: listing.nextPriceDropAt,
    now,
  });

  if (result.changes.length === 0) {
    return listing;
  }

  // Save only if nobody changed this listing meanwhile (for example
  // server.js dropping the same week at the same moment). The "where" below
  // must still match the values we read, otherwise we do nothing.
  const savedChanges = await prisma.$transaction(async (tx) => {
    const claimed = await tx.bookListing.updateMany({
      where: {
        id: listing.id,
        status: "OPEN",
        currentPrice: listing.currentPrice,
        nextPriceDropAt: listing.nextPriceDropAt,
      },
      data: {
        currentPrice: result.newPrice,
        nextPriceDropAt: result.nextPriceDropAt,
      },
    });

    if (claimed.count === 0) return null;

    const rows = [];
    for (const change of result.changes) {
      rows.push(
        await tx.priceChange.create({
          data: { bookListingId: listing.id, ...change },
        })
      );
    }
    return rows;
  });

  if (!savedChanges) {
    return listing; // someone else already handled it
  }

  const updated = {
    ...listing,
    currentPrice: result.newPrice,
    nextPriceDropAt: result.nextPriceDropAt,
  };

  for (const change of savedChanges) {
    await sendPriceNotice(updated, change);
  }

  return updated;
}

// The whole job: drop every due price, then notify anything still unsent.
// Returns numbers so the admin button can show what happened.
async function runPriceDropJob() {
  const now = new Date();

  const due = await prisma.bookListing.findMany({
    where: { status: "OPEN", nextPriceDropAt: { lte: now } },
  });

  let listingsDropped = 0;
  for (const listing of due) {
    const updated = await applyDueDrops(listing, now);
    if (updated.currentPrice !== listing.currentPrice) listingsDropped++;
  }

  const noticesSent = await notifyUnsentPriceChanges();

  return { listingsChecked: due.length, listingsDropped, noticesSent };
}

// ---------- Scheduler ----------

let timer = null;

// Runs the job now and then, for as long as the server is on.
// Change the gap with PRICE_DROP_CHECK_MINUTES in .env (0 turns it off).
function startPriceDropScheduler() {
  if (timer) return;

  const minutes = Number(process.env.PRICE_DROP_CHECK_MINUTES ?? 30);
  if (!Number.isFinite(minutes) || minutes <= 0) {
    console.log("Price-drop scheduler is off (PRICE_DROP_CHECK_MINUTES = 0).");
    return;
  }

  async function safeRun() {
    try {
      const summary = await runPriceDropJob();
      if (summary.listingsDropped > 0 || summary.noticesSent > 0) {
        console.log("Price-drop job:", summary);
      }
    } catch (error) {
      console.error("Price-drop job failed:", error.message);
    }
  }

  // First run shortly after start-up, then repeat.
  setTimeout(safeRun, 15 * 1000).unref();
  timer = setInterval(safeRun, minutes * 60 * 1000);
  timer.unref(); // do not keep the process alive just for this timer
}

module.exports = {
  NOTICE_SUBJECT_PREFIX,
  applyDueDrops,
  notifyUnsentPriceChanges,
  runPriceDropJob,
  startPriceDropScheduler,
};
