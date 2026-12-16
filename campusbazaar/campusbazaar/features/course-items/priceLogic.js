// Feature 1 - the maths only. No database in this file, so it is easy to test.

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function roundMoney(value) {
  return Math.round(Number(value) * 100) / 100;
}

// The admin chooses how much of the original price each condition is worth.
// (These three numbers are on the admin settings page.)
function conditionFactor(condition, settings) {
  if (condition === "LIKE_NEW") return settings.likeNewFactor;
  if (condition === "GOOD") return settings.goodFactor;
  return settings.fairFactor; // FAIR
}

// Suggested resale price = original price x condition factor.
// Example: original 1000, GOOD (0.6) -> 600
function calculateSuggestedPrice(originalPrice, condition, settings) {
  return roundMoney(originalPrice * conditionFactor(condition, settings));
}

// Works out every weekly drop that is due, without touching the database.
//
// Each week the price falls by weeklyDropPercent (of the current price) but
// never below floorPrice. If the server was off for 3 weeks, 3 drops are made.
//
// Returns:
//   changes          list of { oldPrice, newPrice }, one per week
//   newPrice         the price after all drops
//   nextPriceDropAt  when the next drop is due (null once the floor is hit)
function calculateDrops({
  currentPrice,
  floorPrice,
  weeklyDropPercent,
  nextPriceDropAt,
  now,
}) {
  const drop = Number(weeklyDropPercent) / 100;
  const noChange = {
    changes: [],
    newPrice: currentPrice,
    nextPriceDropAt: nextPriceDropAt || null,
  };

  if (!nextPriceDropAt || !(drop > 0)) {
    return noChange;
  }

  let price = currentPrice;
  let next = new Date(nextPriceDropAt);
  const changes = [];

  while (next <= now && price > floorPrice) {
    const newPrice = Math.max(floorPrice, roundMoney(price * (1 - drop)));

    if (newPrice >= price) {
      break; // the drop is too small to change the price, stop
    }

    changes.push({ oldPrice: price, newPrice });
    price = newPrice;
    next = new Date(next.getTime() + WEEK_MS);
  }

  if (changes.length === 0) {
    return noChange;
  }

  return {
    changes,
    newPrice: price,
    nextPriceDropAt: price <= floorPrice ? null : next,
  };
}

module.exports = {
  WEEK_MS,
  roundMoney,
  conditionFactor,
  calculateSuggestedPrice,
  calculateDrops,
};
