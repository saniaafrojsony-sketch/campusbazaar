// REPOSITORY: database access for the weekly price-drop job.
const prisma = require("../../db");

// Open listings whose next weekly drop time has arrived.
function findDueListings(now) {
  return prisma.bookListing.findMany({
    where: { status: "OPEN", nextPriceDropAt: { lte: now } },
  });
}

// Saves the drops for one listing in a single transaction.
//
// The "where" asks for the SAME currentPrice and nextPriceDropAt we read
// earlier. If your groupmate's code (which also drops prices when a listing
// is viewed) changed the listing in the meantime, nothing matches, count is 0
// and we skip - so a drop is never applied twice.
async function saveDrops(listing, changes, newPrice, newNextDropAt) {
  return prisma.$transaction(async (tx) => {
    const result = await tx.bookListing.updateMany({
      where: {
        id: listing.id,
        status: "OPEN",
        currentPrice: listing.currentPrice,
        nextPriceDropAt: listing.nextPriceDropAt,
      },
      data: { currentPrice: newPrice, nextPriceDropAt: newNextDropAt },
    });

    if (result.count === 0) {
      return false;
    }

    for (const change of changes) {
      await tx.priceChange.create({
        data: {
          bookListingId: listing.id,
          oldPrice: change.oldPrice,
          newPrice: change.newPrice,
        },
      });
    }
    return true;
  });
}

// Price changes from the last 14 days that the seller has NOT been told about.
// (Written as SQL because our notice table has no relation to PriceChange.)
function findUnnotifiedChanges(since) {
  return prisma.$queryRaw`
    SELECT pc."id", pc."bookListingId", pc."oldPrice", pc."newPrice"
    FROM "PriceChange" pc
    WHERE pc."changedAt" >= ${since}
      AND NOT EXISTS (
        SELECT 1 FROM "PriceDropNotice" n WHERE n."priceChangeId" = pc."id"
      )
    ORDER BY pc."id" ASC
  `;
}

function findBook(id) {
  return prisma.bookListing.findUnique({ where: { id } });
}

// The notice row is created BEFORE sending. Its priceChangeId is unique, so
// if two runs race, only one of them can create it (the other gets an error).
function createNotice(priceChangeId, sellerId) {
  return prisma.priceDropNotice.create({ data: { priceChangeId, sellerId } });
}

module.exports = {
  findDueListings,
  saveDrops,
  findUnnotifiedChanges,
  findBook,
  createNotice,
};
