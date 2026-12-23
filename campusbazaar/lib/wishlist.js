const prisma = require("../db");
const { notify } = require("./notify");

// Every filled-in field on the wishlist item must match the book:
// - keyword appears in title or courseCode (case-insensitive)
// - courseCode equals the book's courseCode (case-insensitive)
// - currentPrice is at or under maxPrice
function matchesWishlistItem(item, book) {
  const keyword = String(item.keyword || "").trim().toLowerCase();
  const wantedCourse = String(item.courseCode || "").trim().toUpperCase();
  const maxPrice = item.maxPrice != null ? Number(item.maxPrice) : null;

  const title = String(book.title || "").toLowerCase();
  const bookCourse = String(book.courseCode || "").trim().toUpperCase();

  if (keyword) {
    const inTitle = title.includes(keyword);
    const inCourse = bookCourse.toLowerCase().includes(keyword);
    if (!inTitle && !inCourse) return false;
  }

  if (wantedCourse) {
    if (bookCourse !== wantedCourse) return false;
  }

  if (maxPrice !== null && Number.isFinite(maxPrice)) {
    if (Number(book.currentPrice) > maxPrice) return false;
  }

  return Boolean(keyword || wantedCourse || maxPrice !== null);
}

// Check a newly posted (or newly discounted) book against all student wishlists
// and create at most one WISHLIST_MATCH notification per (wishlistId, bookId).
async function notifyWishlistMatchesForBook(book) {
  try {
    if (!book || book.status !== "OPEN") return 0;

    const wishlists = await prisma.wishlistItem.findMany({
      where: {
        userId: { not: book.sellerId },
      },
    });

    let matched = 0;
    for (const item of wishlists) {
      if (!matchesWishlistItem(item, book)) continue;

      matched += 1;
      const coursePart = book.courseCode ? ` (${book.courseCode})` : "";
      const pickupPart = book.pickupPoint ? ` Pickup: ${book.pickupPoint}.` : "";

      await notify({
        userId: item.userId,
        category: "WISHLIST_MATCH",
        title: `Wishlist match: ${book.title}`,
        message: `${book.title}${coursePart} is now listed at ${book.currentPrice} BDT.${pickupPart}`,
        dedupeKey: `wishlist:${item.id}:book:${book.id}`,
        emailQueued: true,
      });
    }

    return matched;
  } catch (error) {
    console.error("notifyWishlistMatchesForBook() failed:", error);
    return 0;
  }
}

module.exports = { matchesWishlistItem, notifyWishlistMatchesForBook };
