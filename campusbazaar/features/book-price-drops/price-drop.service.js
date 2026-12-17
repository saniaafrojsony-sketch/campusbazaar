// SERVICE: weekly price drops + telling the seller about every change.
//
// Already done by your groupmates: the price is dropped "lazily" when someone
// opens a listing. What was missing (and is added here):
//   1. a timer that drops prices even if nobody opens the listing
//   2. a notification to the seller for EACH price change
const { roundMoney } = require("../shared/input");
const { notifyUser } = require("../shared/notify");
const repo = require("./price-drop.repository");

const ONE_WEEK = 7 * 24 * 60 * 60 * 1000;

// ---------- Step 1: apply the drops that are due ----------
async function applyDueDrops() {
  const now = new Date();
  const listings = await repo.findDueListings(now);
  let changedListings = 0;

  for (const listing of listings) {
    const dropFraction = Number(listing.weeklyDropPercent) / 100;
    if (dropFraction <= 0) {
      continue;
    }

    // Drop once for every week that has passed, never below the floor.
    let price = listing.currentPrice;
    let nextDropAt = new Date(listing.nextPriceDropAt);
    const changes = [];

    while (nextDropAt <= now && price > listing.floorPrice) {
      const newPrice = Math.max(
        listing.floorPrice,
        roundMoney(price * (1 - dropFraction))
      );
      if (newPrice >= price) {
        break;
      }
      changes.push({ oldPrice: price, newPrice });
      price = newPrice;
      nextDropAt = new Date(nextDropAt.getTime() + ONE_WEEK);
    }

    if (changes.length === 0) {
      continue;
    }

    // At the floor there is nothing left to drop, so stop the schedule.
    const newNextDropAt = price <= listing.floorPrice ? null : nextDropAt;
    const saved = await repo.saveDrops(listing, changes, price, newNextDropAt);
    if (saved) {
      changedListings++;
    }
  }

  return changedListings;
}

// ---------- Step 2: tell sellers about every change ----------
async function notifySellers() {
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const changes = await repo.findUnnotifiedChanges(since);
  let sent = 0;

  for (const change of changes) {
    const book = await repo.findBook(change.bookListingId);
    if (!book) {
      continue;
    }

    // Claim the change first; if someone else already did, skip it.
    try {
      await repo.createNotice(change.id, book.sellerId);
    } catch (error) {
      continue;
    }

    const atFloor = change.newPrice <= book.floorPrice;
    const message =
      `The price of "${book.title}" dropped from ${change.oldPrice} to ${change.newPrice}.` +
      (atFloor ? " It has reached your minimum price, so it will not drop any more." : "");

    await notifyUser(book.sellerId, "Price dropped: " + book.title, message);
    sent++;
  }

  return sent;
}

// Runs both steps. Called by the timer and by the admin "run now" endpoint.
async function runPriceDropJob() {
  const listingsChanged = await applyDueDrops();
  const notificationsSent = await notifySellers();
  return { listingsChanged, notificationsSent };
}

// Starts the hourly timer. Turn it off with PRICE_DROP_JOB=off in .env.
function startPriceDropTimer() {
  if (String(process.env.PRICE_DROP_JOB || "").toLowerCase() === "off") {
    console.log("Price drop job is switched off.");
    return;
  }

  const run = () =>
    runPriceDropJob().catch((error) =>
      console.error("Price drop job failed:", error.message)
    );

  setTimeout(run, 15 * 1000); // once, shortly after the server starts
  setInterval(run, 60 * 60 * 1000); // then every hour
  console.log("Price drop job is running every hour.");
}

module.exports = { runPriceDropJob, startPriceDropTimer };
