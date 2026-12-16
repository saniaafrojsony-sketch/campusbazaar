// Feature 2 - bulk discount maths. No database in this file.

// Used only until the admin saves their own settings.
const DEFAULT_MIN_MEALS = 20;
const DEFAULT_TIERS = [
  { minQuantity: 20, discountPercent: 5 },
  { minQuantity: 50, discountPercent: 10 },
  { minQuantity: 100, discountPercent: 15 },
];

function roundMoney(value) {
  return Math.round(Number(value) * 100) / 100;
}

// Finds the discount for a quantity: the tier with the biggest minQuantity
// that the order still reaches.
// Example tiers 20 -> 5%, 50 -> 10%:   25 meals -> 5%,  60 meals -> 10%,  10 meals -> 0%
function pickDiscountPercent(tiers, quantity) {
  let best = 0;
  let bestMin = -1;
  for (const tier of tiers) {
    if (quantity >= tier.minQuantity && tier.minQuantity > bestMin) {
      best = tier.discountPercent;
      bestMin = tier.minQuantity;
    }
  }
  return best;
}

// Works out every number of a bulk order.
// The discount is taken off the whole total, then the platform fee is
// calculated on what the group actually pays.
function calculateBulkTotal(unitPrice, quantity, tiers, feePercent) {
  const subtotal = roundMoney(unitPrice * quantity);
  const discountPercent = pickDiscountPercent(tiers, quantity);
  const discountAmount = roundMoney((subtotal * discountPercent) / 100);
  const totalAmount = roundMoney(subtotal - discountAmount);
  const platformFee = roundMoney((totalAmount * (feePercent || 0)) / 100);

  return { subtotal, discountPercent, discountAmount, totalAmount, platformFee };
}

// Checks what the admin typed on the settings form.
// Returns { data: { minMeals, tiers } } or { error: "message" }.
function readBulkSettingsInput(body) {
  const minMeals = Number(body.minMeals);

  if (!Number.isInteger(minMeals) || minMeals < 2 || minMeals > 1000) {
    return { error: "Minimum meals must be a whole number from 2 to 1000." };
  }

  if (!Array.isArray(body.tiers) || body.tiers.length > 10) {
    return { error: "Tiers must be a list with at most 10 entries." };
  }

  const tiers = [];
  const seen = new Set();

  for (const raw of body.tiers) {
    const minQuantity = Number(raw && raw.minQuantity);
    const discountPercent = Number(raw && raw.discountPercent);

    if (!Number.isInteger(minQuantity) || minQuantity < 1 || minQuantity > 100000) {
      return { error: "Each tier needs a whole number of meals (minQuantity)." };
    }
    if (
      !Number.isFinite(discountPercent) ||
      discountPercent < 0 ||
      discountPercent > 90
    ) {
      return { error: "Each tier discount must be between 0 and 90 percent." };
    }
    if (seen.has(minQuantity)) {
      return { error: `Two tiers use the same quantity (${minQuantity}).` };
    }

    seen.add(minQuantity);
    tiers.push({ minQuantity, discountPercent: roundMoney(discountPercent) });
  }

  tiers.sort((a, b) => a.minQuantity - b.minQuantity);
  return { data: { minMeals, tiers } };
}

module.exports = {
  DEFAULT_MIN_MEALS,
  DEFAULT_TIERS,
  pickDiscountPercent,
  calculateBulkTotal,
  readBulkSettingsInput,
};
