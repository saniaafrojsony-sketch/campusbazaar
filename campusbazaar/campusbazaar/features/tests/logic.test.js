// Checks the maths of my four features. No database or server needed.
//
// Run it from the campusbazaar folder:
//     node features/tests/logic.test.js
//
// If everything is fine you see "All checks passed".

const assert = require("node:assert");

const {
  calculateSuggestedPrice,
  calculateDrops,
  WEEK_MS,
} = require("../course-items/priceLogic");
const {
  pickDiscountPercent,
  calculateBulkTotal,
  readBulkSettingsInput,
  DEFAULT_TIERS,
} = require("../group-orders/discount");
const {
  dayRange,
  consumeNotice,
  consumeByTime,
} = require("../pickup-orders/pickupLogic");

let count = 0;
function check(name, fn) {
  fn();
  count++;
  console.log("  ok -", name);
}

console.log("Feature 1: course items");

const factors = { likeNewFactor: 0.75, goodFactor: 0.6, fairFactor: 0.4 };

check("suggested price = original x condition factor", () => {
  assert.strictEqual(calculateSuggestedPrice(1000, "LIKE_NEW", factors), 750);
  assert.strictEqual(calculateSuggestedPrice(1000, "GOOD", factors), 600);
  assert.strictEqual(calculateSuggestedPrice(1000, "FAIR", factors), 400);
});

check("suggested price follows the admin's factors", () => {
  const custom = { ...factors, goodFactor: 0.5 };
  assert.strictEqual(calculateSuggestedPrice(800, "GOOD", custom), 400);
});

const start = new Date("2026-12-01T00:00:00Z");

check("no drop before the first week passes", () => {
  const result = calculateDrops({
    currentPrice: 500,
    floorPrice: 300,
    weeklyDropPercent: 10,
    nextPriceDropAt: new Date(start.getTime() + WEEK_MS),
    now: new Date(start.getTime() + 3 * 24 * 60 * 60 * 1000),
  });
  assert.strictEqual(result.changes.length, 0);
  assert.strictEqual(result.newPrice, 500);
});

check("one week passed = one 10% drop", () => {
  const result = calculateDrops({
    currentPrice: 500,
    floorPrice: 300,
    weeklyDropPercent: 10,
    nextPriceDropAt: new Date(start.getTime() + WEEK_MS),
    now: new Date(start.getTime() + WEEK_MS + 1000),
  });
  assert.deepStrictEqual(result.changes, [{ oldPrice: 500, newPrice: 450 }]);
  assert.strictEqual(result.newPrice, 450);
  assert.strictEqual(
    result.nextPriceDropAt.getTime(),
    start.getTime() + 2 * WEEK_MS
  );
});

check("three missed weeks = three drops, one change each", () => {
  const result = calculateDrops({
    currentPrice: 1000,
    floorPrice: 100,
    weeklyDropPercent: 10,
    nextPriceDropAt: new Date(start.getTime() + WEEK_MS),
    now: new Date(start.getTime() + 3 * WEEK_MS + 1000),
  });
  assert.deepStrictEqual(
    result.changes.map((c) => c.newPrice),
    [900, 810, 729]
  );
});

check("price never goes below the floor, and drops stop there", () => {
  const result = calculateDrops({
    currentPrice: 320,
    floorPrice: 300,
    weeklyDropPercent: 20,
    nextPriceDropAt: new Date(start.getTime() + WEEK_MS),
    now: new Date(start.getTime() + 10 * WEEK_MS),
  });
  assert.strictEqual(result.newPrice, 300);
  assert.strictEqual(result.changes.length, 1);
  assert.strictEqual(result.nextPriceDropAt, null);
});

check("a 0% drop changes nothing", () => {
  const result = calculateDrops({
    currentPrice: 500,
    floorPrice: 300,
    weeklyDropPercent: 0,
    nextPriceDropAt: new Date(start.getTime() + WEEK_MS),
    now: new Date(start.getTime() + 5 * WEEK_MS),
  });
  assert.strictEqual(result.changes.length, 0);
});

console.log("Feature 2: group orders");

check("tier is the biggest one the order reaches", () => {
  assert.strictEqual(pickDiscountPercent(DEFAULT_TIERS, 19), 0);
  assert.strictEqual(pickDiscountPercent(DEFAULT_TIERS, 20), 5);
  assert.strictEqual(pickDiscountPercent(DEFAULT_TIERS, 49), 5);
  assert.strictEqual(pickDiscountPercent(DEFAULT_TIERS, 50), 10);
  assert.strictEqual(pickDiscountPercent(DEFAULT_TIERS, 500), 15);
});

check("tier order in the list does not matter", () => {
  const shuffled = [DEFAULT_TIERS[2], DEFAULT_TIERS[0], DEFAULT_TIERS[1]];
  assert.strictEqual(pickDiscountPercent(shuffled, 60), 10);
});

check("bulk total: 25 x 80 BDT with 5% off, 5% fee", () => {
  const money = calculateBulkTotal(80, 25, DEFAULT_TIERS, 5);
  assert.strictEqual(money.subtotal, 2000);
  assert.strictEqual(money.discountPercent, 5);
  assert.strictEqual(money.discountAmount, 100);
  assert.strictEqual(money.totalAmount, 1900);
  assert.strictEqual(money.platformFee, 95);
});

check("no discount below the first tier", () => {
  const money = calculateBulkTotal(100, 10, DEFAULT_TIERS, 5);
  assert.strictEqual(money.discountAmount, 0);
  assert.strictEqual(money.totalAmount, 1000);
});

check("admin settings form: valid input is sorted and accepted", () => {
  const input = readBulkSettingsInput({
    minMeals: 20,
    tiers: [
      { minQuantity: 50, discountPercent: 10 },
      { minQuantity: 20, discountPercent: 5 },
    ],
  });
  assert.strictEqual(input.error, undefined);
  assert.deepStrictEqual(input.data.tiers.map((t) => t.minQuantity), [20, 50]);
});

check("admin settings form: bad input is rejected", () => {
  assert.ok(readBulkSettingsInput({ minMeals: 1, tiers: [] }).error);
  assert.ok(readBulkSettingsInput({ minMeals: 20, tiers: "x" }).error);
  assert.ok(
    readBulkSettingsInput({
      minMeals: 20,
      tiers: [{ minQuantity: 20, discountPercent: 150 }],
    }).error
  );
  assert.ok(
    readBulkSettingsInput({
      minMeals: 20,
      tiers: [
        { minQuantity: 20, discountPercent: 5 },
        { minQuantity: 20, discountPercent: 8 },
      ],
    }).error
  );
});

console.log("Feature 4: pickup");

check("today in Dhaka (UTC+6) is worked out correctly", () => {
  // 2026-12-16 20:00 UTC is already 2026-12-17 02:00 in Dhaka.
  const day = dayRange("", 360, new Date("2026-12-16T20:00:00Z"));
  assert.strictEqual(day.label, "2026-12-17");
  assert.strictEqual(day.start.toISOString(), "2026-12-16T18:00:00.000Z");
  assert.strictEqual(day.end.toISOString(), "2026-12-17T18:00:00.000Z");
});

check("a given date is used as written", () => {
  const day = dayRange("2026-12-16", 360);
  assert.strictEqual(day.label, "2026-12-16");
  assert.strictEqual(day.start.toISOString(), "2026-12-15T18:00:00.000Z");
});

check("impossible dates are rejected", () => {
  assert.strictEqual(dayRange("2026-02-31", 360), null);
  assert.strictEqual(dayRange("16-12-2026", 360), null);
});

check("consume-within notice text", () => {
  assert.match(consumeNotice(4), /Consume within 4 hours/);
  assert.match(consumeNotice(1), /Consume within 1 hour of/);
  assert.match(consumeNotice(null), /No consume-within time/);
});

check("consume-by time counts from collection", () => {
  const by = consumeByTime(3, "2026-12-16T10:00:00Z");
  assert.strictEqual(by.toISOString(), "2026-12-16T13:00:00.000Z");
  assert.strictEqual(consumeByTime(3, null), null);
  assert.strictEqual(consumeByTime(null, "2026-12-16T10:00:00Z"), null);
});

console.log(`\nAll checks passed (${count}).`);
