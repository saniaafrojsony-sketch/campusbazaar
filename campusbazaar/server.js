require("dotenv").config();
const express = require("express");
const path = require("path");
const crypto = require("crypto");
const cookieSession = require("cookie-session");
const bcrypt = require("bcryptjs");
const prisma = require("./db");
const {
  computeTrustStats,
  getTrustSettings,
  refreshSellerTrust,
  refreshSellerTrustIfSellerLike,
  refreshAllSellersTrust,
} = require("./trust");
const { notify } = require("./lib/notify");
const { notifyWishlistMatchesForBook } = require("./lib/wishlist");

const app = express();
const PORT = process.env.PORT || 3000;

const DEFAULT_BULK_TIERS = [
  { minMeals: 10, discountPercent: 8 },
  { minMeals: 25, discountPercent: 14 },
  { minMeals: 50, discountPercent: 20 },
];

// Used until the admin saves settings (and as a safety net if the row is missing).
const DEFAULT_SETTINGS = {
  minFoodPrice: 20,
  maxFoodPrice: 500,
  weeklyPriceDropPercent: 10,
  likeNewFactor: 0.75,
  goodFactor: 0.6,
  fairFactor: 0.4,
  defaultMaxPerOrder: 5,
 feature/admin-dashboard-ratul
  platformFeePercent: 5,
  lateFeePerDay: 25,
  lowTrustThreshold: 62,
  sellerReportLimit: 3,
  buyerNoShowLimit: 3,
  buyerBlockDays: 7,
  trustWeightRating: 75,
  trustWeightCompleted: 1.5,
  trustWeightUpheld: 15,
  trustWeightMissed: 10,
  bulkDiscountTiers: DEFAULT_BULK_TIERS,
  paymentUnconfirmedDays: 3,

  trustWeightRating: 60,
  trustWeightCompleted: 20,
  trustWeightReports: 10,
  trustWeightMissed: 10,
  trustCompletedTarget: 20,
  trustAlertThreshold: 60,
 main
};

const FOOD_CATEGORIES = ["MAIN", "SNACK", "DESSERT", "DRINK", "OTHER"];

// One fixed list for both sellers and students, so the allergen warning can
// compare exact names instead of guessing at free text.
const ALLERGENS = [
  "nuts",
  "dairy",
  "gluten",
  "egg",
  "soy",
  "shellfish",
  "fish",
  "sesame",
];

// ---------- Middleware ----------
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
 feature/disputes-autoblock-Faria


app.set("trust proxy", 1);

 main
app.use(
  cookieSession({
    name: "campusbazaar.sid",
    keys: [process.env.SESSION_SECRET || "dev-secret"],
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 1000 * 60 * 60 * 24 * 7,
  }),
);
app.use(express.static(path.join(__dirname, "public")));

// ---------- Small helpers ----------
function cleanEmail(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

// Never send the password hash to the browser.
function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    allergens: user.allergens || [],
    isSuspended: Boolean(user.isSuspended),
    clubName: user.clubName || null,
    clubRepApproved: Boolean(user.clubRepApproved),
    trustScore: user.trustScore,
    averageRating: user.averageRating || 0,
    ratingCount: user.ratingCount || 0,
  };
}

function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  next();
}

function requireSeller(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  if (req.session.user.role !== "SELLER") {
    return res.status(403).json({ error: "Only sellers can do this." });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  if (req.session.user.role !== "ADMIN") {
    return res.status(403).json({ error: "Only the admin can do this." });
  }
  next();
}

// ---------- Settings helpers ----------
// Read the single settings row. Falls back to the defaults if it is missing.
async function getSettings() {
  const row = await prisma.platformSetting.findUnique({ where: { id: 1 } });
  return row || DEFAULT_SETTINGS;
}

// Only these fields are safe to show in the browser.
function publicSettings(settings) {
  const tiers = Array.isArray(settings.bulkDiscountTiers)
    ? settings.bulkDiscountTiers
    : DEFAULT_BULK_TIERS;

  return {
 feature/admin-dashboard-ratul
    minFoodPrice: settings.minFoodPrice ?? DEFAULT_SETTINGS.minFoodPrice,
    maxFoodPrice: settings.maxFoodPrice ?? DEFAULT_SETTINGS.maxFoodPrice,
    weeklyPriceDropPercent:
      settings.weeklyPriceDropPercent ?? DEFAULT_SETTINGS.weeklyPriceDropPercent,
    likeNewFactor: settings.likeNewFactor ?? DEFAULT_SETTINGS.likeNewFactor,
    goodFactor: settings.goodFactor ?? DEFAULT_SETTINGS.goodFactor,
    fairFactor: settings.fairFactor ?? DEFAULT_SETTINGS.fairFactor,
    defaultMaxPerOrder:
      settings.defaultMaxPerOrder ?? DEFAULT_SETTINGS.defaultMaxPerOrder,
    platformFeePercent:
      settings.platformFeePercent ?? DEFAULT_SETTINGS.platformFeePercent,
    lateFeePerDay: settings.lateFeePerDay ?? DEFAULT_SETTINGS.lateFeePerDay,
    lowTrustThreshold:
      settings.lowTrustThreshold ?? DEFAULT_SETTINGS.lowTrustThreshold,
    sellerReportLimit:
      settings.sellerReportLimit ?? DEFAULT_SETTINGS.sellerReportLimit,
    buyerNoShowLimit:
      settings.buyerNoShowLimit ?? DEFAULT_SETTINGS.buyerNoShowLimit,
    buyerBlockDays: settings.buyerBlockDays ?? DEFAULT_SETTINGS.buyerBlockDays,
    trustWeightRating:
      settings.trustWeightRating ?? DEFAULT_SETTINGS.trustWeightRating,
    trustWeightCompleted:
      settings.trustWeightCompleted ?? DEFAULT_SETTINGS.trustWeightCompleted,
    trustWeightUpheld:
      settings.trustWeightUpheld ?? DEFAULT_SETTINGS.trustWeightUpheld,
    trustWeightMissed:
      settings.trustWeightMissed ?? DEFAULT_SETTINGS.trustWeightMissed,
    bulkDiscountTiers: tiers,
    paymentUnconfirmedDays:
      settings.paymentUnconfirmedDays ?? DEFAULT_SETTINGS.paymentUnconfirmedDays,

    minFoodPrice: settings.minFoodPrice,
    maxFoodPrice: settings.maxFoodPrice,
    weeklyPriceDropPercent: settings.weeklyPriceDropPercent,
    likeNewFactor: settings.likeNewFactor,
    goodFactor: settings.goodFactor,
    fairFactor: settings.fairFactor,
    defaultMaxPerOrder: settings.defaultMaxPerOrder ?? 5,
    trustWeightRating: settings.trustWeightRating ?? 60,
    trustWeightCompleted: settings.trustWeightCompleted ?? 20,
    trustWeightReports: settings.trustWeightReports ?? 10,
    trustWeightMissed: settings.trustWeightMissed ?? 10,
    trustCompletedTarget: settings.trustCompletedTarget ?? 20,
    trustAlertThreshold: settings.trustAlertThreshold ?? 60,
 main
  };
}

// ---------- Book listing helpers ----------
const BOOK_TYPES = ["BOOK", "OTHER"];
const BOOK_CONDITIONS = ["LIKE_NEW", "GOOD", "FAIR"];

function roundMoney(value) {
  return Math.round(value * 100) / 100;
}

// The admin picks how much of the original price each condition is worth.
function conditionFactor(condition, settings) {
  if (condition === "LIKE_NEW") return settings.likeNewFactor;
  if (condition === "GOOD") return settings.goodFactor;
  return settings.fairFactor;
}

function suggestedBookPrice(originalPrice, condition, settings) {
  return roundMoney(originalPrice * conditionFactor(condition, settings));
}

// Read and check the book form. Returns { data } or { error }.
function readBookInput(body, settings) {
  const title = String(body.title || "").trim();
  const photoUrl = String(body.photoUrl || "").trim();
  const itemType = String(body.itemType || "BOOK").toUpperCase();
  const courseCode = String(body.courseCode || "")
    .trim()
    .toUpperCase();
  const condition = String(body.condition || "").toUpperCase();
 feature/disputes-autoblock-Faria

  const pickupPoint = String(body.pickupPoint || "").trim();
 main
  const originalPrice = Number(body.originalPrice);
  const askingPrice = Number(body.askingPrice);
  const floorPrice = Number(body.floorPrice);

  if (title.length < 2 || title.length > 100) {
    return { error: "Title must be 2 to 100 characters." };
  }
  if (!BOOK_TYPES.includes(itemType)) {
    return { error: "Item type must be Book or Other." };
  }
  if (courseCode && !/^[A-Z0-9 -]{2,20}$/.test(courseCode)) {
    return {
      error: "Course code can only use letters, numbers, spaces and hyphens.",
    };
  }
  if (!BOOK_CONDITIONS.includes(condition)) {
    return { error: "Condition must be Like new, Good or Fair." };
  }
  if (
    !Number.isFinite(originalPrice) ||
    originalPrice < 1 ||
    originalPrice > 100000
  ) {
    return { error: "Original price must be between 1 and 100000 BDT." };
  }
  if (
    !Number.isFinite(askingPrice) ||
    askingPrice < 1 ||
    askingPrice > originalPrice
  ) {
    return { error: "Asking price must be between 1 and the original price." };
  }
  if (
    !Number.isFinite(floorPrice) ||
    floorPrice < 1 ||
    floorPrice > askingPrice
  ) {
    return { error: "Floor price must be between 1 and the asking price." };
  }
 feature/disputes-autoblock-Faria
  if (photoUrl && !/^https?:\/\//i.test(photoUrl) && !photoUrl.startsWith("/")) {


  if (
    photoUrl &&
    !/^https?:\/\//i.test(photoUrl) &&
    !photoUrl.startsWith("/")
  ) {
 main
    return { error: "Photo URL must start with http:// or https://." };
  }

  if (pickupPoint.length > 60) {
    return { error: "Pickup point must be 60 characters or fewer." };
  }

  return {
    data: {
      title,
      photoUrl: photoUrl || null,
      itemType,
      courseCode: courseCode || null,
      condition,
      pickupPoint: pickupPoint || null,
      originalPrice: roundMoney(originalPrice),
      suggestedPrice: suggestedBookPrice(originalPrice, condition, settings),
      askingPrice: roundMoney(askingPrice),
      floorPrice: roundMoney(floorPrice),
    },
  };
}

// Drop the price once for every week that has passed, but never below the
// floor. Saves each change so the listing keeps a price history.
async function applyWeeklyDrops(listing) {
  if (listing.status !== "OPEN" || !listing.nextPriceDropAt) {
    return listing;
  }
  const drop = Number(listing.weeklyDropPercent) / 100;
  if (drop <= 0) {
    return listing;
  }
  const now = new Date();
  let price = listing.currentPrice;
  let next = new Date(listing.nextPriceDropAt);
  const changes = [];

  while (next <= now && price > listing.floorPrice) {
    const newPrice = Math.max(
      listing.floorPrice,
      roundMoney(price * (1 - drop)),
    );
    if (newPrice >= price) {
      break;
    }
    changes.push({ oldPrice: price, newPrice });
    price = newPrice;
    next = new Date(next.getTime() + 7 * 24 * 60 * 60 * 1000);
  }

  if (changes.length === 0) {
    return listing;
  }

  const nextPriceDropAt = price <= listing.floorPrice ? null : next;
  await prisma.$transaction([
    prisma.bookListing.update({
      where: { id: listing.id },
      data: { currentPrice: price, nextPriceDropAt },
    }),
    ...changes.map((change) =>
      prisma.priceChange.create({
        data: { bookListingId: listing.id, ...change },
      }),
    ),
  ]);

  await notify({
    userId: listing.sellerId,
    category: "PRICE_DROP",
    title: `Weekly price drop: ${listing.title}`,
    message: `Your listing dropped from ${listing.currentPrice} BDT to ${price} BDT.`,
    dedupeKey: `price-drop:${listing.id}:${price}`,
    emailQueued: true,
  });

  const updated = { ...listing, currentPrice: price, nextPriceDropAt };
  // The count was read before these drops were saved, so add them in.
  if (updated._count && updated._count.priceChanges != null) {
    updated._count = {
      ...updated._count,
      priceChanges: updated._count.priceChanges + changes.length,
    };
  }
  return updated;
}

// ---------- Food listing helpers ----------
// A listing is OPEN until the seller closes it, the cutoff passes,
// or the quantity reaches zero.
function listingStatus(listing) {
  if (listing.status === "CLOSED") {
    return "CLOSED";
  }
  if (listing.quantityLeft <= 0) {
    return "SOLD_OUT";
  }
  if (new Date(listing.orderCutoff) <= new Date()) {
    return "CLOSED";
  }
  return "OPEN";
}

// Return a listing with the status calculated for right now.
function withStatus(listing) {
  return { ...listing, status: listingStatus(listing) };
}

function toBool(value) {
  return value === true || value === "true" || value === "on" || value === 1;
}

// Keep only known allergen names, without duplicates.
function readAllergenList(value) {
  const raw = Array.isArray(value) ? value : String(value || "").split(",");
  const cleaned = raw
    .map((item) => String(item).trim().toLowerCase())
    .filter((item) => ALLERGENS.includes(item));
  return [...new Set(cleaned)];
}

// Read and check the listing form. Returns { data } or { error }.
function readFoodInput(body, settings) {
  const name = String(body.name || "").trim();
  const photoUrl = String(body.photoUrl || "").trim();
 feature/disputes-autoblock-Faria
  const allergens = String(body.allergens || "").trim();
  const price = Number(body.price);
  const quantityCap = Number(body.quantityCap);

  const allergens = readAllergenList(body.allergens);
  const category = String(body.category || "OTHER")
    .trim()
    .toUpperCase();
  const pickupPoint = String(body.pickupPoint || "").trim();

  const price = Number(body.price);
  const quantityCap = Number(body.quantityCap);
  const maxPerOrder = Number(body.maxPerOrder);
  const hasConsumeWithin =
    body.consumeWithinHours !== "" && body.consumeWithinHours != null;
  const consumeWithinHours = hasConsumeWithin
    ? Number(body.consumeWithinHours)
    : null;

 main
  const orderCutoff = new Date(body.orderCutoff);
  const pickupStart = new Date(body.pickupStart);
  const pickupEnd = new Date(body.pickupEnd);

  if (name.length < 2 || name.length > 80) {
    return { error: "Food name must be 2 to 80 characters." };
  }
  if (
    !Number.isFinite(price) ||
    price < settings.minFoodPrice ||
    price > settings.maxFoodPrice
  ) {
    return {
      error: `Price must be between ${settings.minFoodPrice} and ${settings.maxFoodPrice} BDT.`,
    };
  }
  if (!Number.isInteger(quantityCap) || quantityCap < 1 || quantityCap > 500) {
    return { error: "Quantity cap must be a whole number between 1 and 500." };
  }
 feature/disputes-autoblock-Faria
  if (photoUrl && !/^https?:\/\//i.test(photoUrl) && !photoUrl.startsWith("/")) {
    return { error: "Photo URL must start with http:// or https://." };
  }
  if (allergens.length > 200) {
    return { error: "Allergens list is too long (max 200 characters)." };


  if (!FOOD_CATEGORIES.includes(category)) {
    return { error: "Please choose a valid food category." };
  }

  if (pickupPoint.length < 2 || pickupPoint.length > 60) {
    return { error: "Pickup point must be 2 to 60 characters." };
  }

  if (!Number.isInteger(maxPerOrder) || maxPerOrder < 1 || maxPerOrder > 50) {
    return {
      error: "Per-order limit must be a whole number between 1 and 50.",
    };
  }

  if (maxPerOrder > quantityCap) {
    return {
      error: "Per-order limit cannot be more than the quantity cap.",
    };
  }

  if (
    consumeWithinHours !== null &&
    (!Number.isInteger(consumeWithinHours) ||
      consumeWithinHours < 1 ||
      consumeWithinHours > 168)
  ) {
    return {
      error: "Consume within must be a whole number of hours (1 to 168).",
    };
  }

  if (
    photoUrl &&
    !/^https?:\/\//i.test(photoUrl) &&
    !photoUrl.startsWith("/")
  ) {
    return { error: "Photo URL must start with http:// or https://." };
 main
  }
  if (
    Number.isNaN(orderCutoff.getTime()) ||
    Number.isNaN(pickupStart.getTime()) ||
    Number.isNaN(pickupEnd.getTime())
  ) {
    return { error: "Please fill in the cutoff and pickup times." };
  }
  if (orderCutoff <= new Date()) {
    return { error: "Order cutoff must be in the future." };
  }
  if (pickupEnd <= pickupStart) {
    return { error: "Pickup end must be after pickup start." };
  }
  if (orderCutoff > pickupStart) {
    return { error: "Order cutoff must be before pickup starts." };
  }

  return {
    data: {
      name,
      photoUrl: photoUrl || null,
      price,
      quantityCap,
      category,
      pickupPoint,
      maxPerOrder,
      consumeWithinHours,
      allergens,
      isHalal: toBool(body.isHalal),
      isVeg: toBool(body.isVeg),
      orderCutoff,
      pickupStart,
      pickupEnd,
    },
  };
}

 feature/admin-dashboard-ratul
// Read and check the admin settings form. Merges partial updates over current settings.
function readSettingsInput(body, current) {
  const cur = publicSettings(current || DEFAULT_SETTINGS);
  const pickNum = (val, fallback) =>
    val !== undefined && val !== "" && val !== null ? Number(val) : fallback;

  const minFoodPrice = pickNum(body.minFoodPrice, cur.minFoodPrice);
  const maxFoodPrice = pickNum(body.maxFoodPrice, cur.maxFoodPrice);
  const weeklyPriceDropPercent = pickNum(
    body.weeklyPriceDropPercent,
    cur.weeklyPriceDropPercent
  );
  const likeNewFactor = pickNum(body.likeNewFactor, cur.likeNewFactor);
  const goodFactor = pickNum(body.goodFactor, cur.goodFactor);
  const fairFactor = pickNum(body.fairFactor, cur.fairFactor);
  const platformFeePercent = pickNum(
    body.platformFeePercent,
    cur.platformFeePercent
  );
  const lateFeePerDay = pickNum(body.lateFeePerDay, cur.lateFeePerDay);
  const lowTrustThreshold = pickNum(
    body.lowTrustThreshold,
    cur.lowTrustThreshold
  );
  const sellerReportLimit = pickNum(
    body.sellerReportLimit ?? body.upheldReportsForSuspension,
    cur.sellerReportLimit
  );
  const buyerNoShowLimit = pickNum(
    body.buyerNoShowLimit ?? body.missedPickupsForBlock,
    cur.buyerNoShowLimit
  );
  const buyerBlockDays = pickNum(
    body.buyerBlockDays ?? body.blockDurationDays,
    cur.buyerBlockDays
  );
  const trustWeightRating = pickNum(
    body.trustWeightRating,
    cur.trustWeightRating
  );
  const trustWeightCompleted = pickNum(
    body.trustWeightCompleted,
    cur.trustWeightCompleted
  );
  const trustWeightUpheld = pickNum(
    body.trustWeightUpheld,
    cur.trustWeightUpheld
  );
  const trustWeightMissed = pickNum(
    body.trustWeightMissed,
    cur.trustWeightMissed
  );
  const paymentUnconfirmedDays = pickNum(
    body.paymentUnconfirmedDays,
    cur.paymentUnconfirmedDays
  );

// Read and check the admin settings form. Returns { data } or { error }.
function readSettingsInput(body, current = DEFAULT_SETTINGS) {
  const minFoodPrice = Number(body.minFoodPrice);
  const maxFoodPrice = Number(body.maxFoodPrice);
  const weeklyPriceDropPercent = Number(body.weeklyPriceDropPercent);
  const likeNewFactor = Number(body.likeNewFactor);
  const goodFactor = Number(body.goodFactor);
  const fairFactor = Number(body.fairFactor);
 main

  const readNumber = (name, fallback) => {
    const raw = body[name];
    if (raw === undefined || raw === null || raw === "") return Number(fallback);
    return Number(raw);
  };

  const trustWeightRating = readNumber(
    "trustWeightRating",
    current.trustWeightRating ?? 60,
  );
  const trustWeightCompleted = readNumber(
    "trustWeightCompleted",
    current.trustWeightCompleted ?? 20,
  );
  const trustWeightReports = readNumber(
    "trustWeightReports",
    current.trustWeightReports ?? 10,
  );
  const trustWeightMissed = readNumber(
    "trustWeightMissed",
    current.trustWeightMissed ?? 10,
  );
  const trustCompletedTarget = readNumber(
    "trustCompletedTarget",
    current.trustCompletedTarget ?? 20,
  );
  const trustAlertThreshold = readNumber(
    "trustAlertThreshold",
    current.trustAlertThreshold ?? 60,
  );

  if (
    !Number.isFinite(minFoodPrice) ||
    minFoodPrice < 1 ||
    minFoodPrice > 100000
  ) {
    return { error: "Minimum food price must be between 1 and 100000 BDT." };
  }
  if (
    !Number.isFinite(maxFoodPrice) ||
    maxFoodPrice <= minFoodPrice ||
    maxFoodPrice > 100000
  ) {
    return { error: "Maximum food price must be above the minimum price." };
  }
  if (
    !Number.isFinite(weeklyPriceDropPercent) ||
    weeklyPriceDropPercent < 0 ||
    weeklyPriceDropPercent > 100
  ) {
    return { error: "Weekly price drop must be between 0 and 100 percent." };
  }

  const factors = [
    ["Like New", likeNewFactor],
    ["Good", goodFactor],
    ["Fair", fairFactor],
  ];
  for (const [label, factor] of factors) {
    if (!Number.isFinite(factor) || factor < 0.05 || factor > 1) {
      return { error: `${label} condition factor must be between 0.05 and 1.` };
    }
  }

 feature/admin-dashboard-ratul
  if (
    !Number.isFinite(platformFeePercent) ||
    platformFeePercent < 0 ||
    platformFeePercent > 50
  ) {
    return { error: "Platform fee must be between 0 and 50 percent." };
  }

  if (
    !Number.isFinite(lateFeePerDay) ||
    lateFeePerDay < 0 ||
    lateFeePerDay > 5000
  ) {
    return { error: "Late fee per day must be between 0 and 5000 BDT." };
  }

  if (
    !Number.isFinite(lowTrustThreshold) ||
    lowTrustThreshold < 0 ||
    lowTrustThreshold > 100
  ) {
    return { error: "Low trust score threshold must be between 0 and 100." };
  }

  if (
    !Number.isInteger(sellerReportLimit) ||
    sellerReportLimit < 1 ||
    sellerReportLimit > 50
  ) {
    return {
      error: "Upheld reports for suspension must be a whole number (1 to 50).",
    };
  }

  if (
    !Number.isInteger(buyerNoShowLimit) ||
    buyerNoShowLimit < 1 ||
    buyerNoShowLimit > 50
  ) {
    return {
      error: "Missed pickups for block must be a whole number (1 to 50).",
    };
  }

  if (
    !Number.isInteger(buyerBlockDays) ||
    buyerBlockDays < 1 ||
    buyerBlockDays > 365
  ) {
    return {
      error: "Block duration must be a whole number of days (1 to 365).",

  const weights = [
    ["Rating", trustWeightRating],
    ["Completed orders", trustWeightCompleted],
    ["Upheld reports", trustWeightReports],
    ["Missed pickups", trustWeightMissed],
  ];

  for (const [label, weight] of weights) {
    if (!Number.isFinite(weight) || weight < 0 || weight > 100) {
      return { error: `${label} trust weight must be between 0 and 100.` };
    }
  }

  if (
    trustWeightRating + trustWeightCompleted + trustWeightReports + trustWeightMissed <= 0
  ) {
    return { error: "At least one trust weight must be greater than 0." };
  }

  if (
    !Number.isInteger(trustCompletedTarget) ||
    trustCompletedTarget < 1 ||
    trustCompletedTarget > 500
  ) {
    return {
      error: "Completed orders target for a full score must be 1 to 500.",
 main
    };
  }

  if (
 feature/admin-dashboard-ratul
    !Number.isInteger(paymentUnconfirmedDays) ||
    paymentUnconfirmedDays < 1 ||
    paymentUnconfirmedDays > 60
  ) {
    return {
      error:
        "Payment overdue reminder days must be a whole number (1 to 60).",
    };
  }

  const weights = [
    ["Rating weight", trustWeightRating],
    ["Completed order weight", trustWeightCompleted],
    ["Upheld report penalty", trustWeightUpheld],
    ["Missed pickup penalty", trustWeightMissed],
  ];
  for (const [label, weight] of weights) {
    if (!Number.isFinite(weight) || weight < 0 || weight > 500) {
      return { error: `${label} must be between 0 and 500.` };
    }
  }

  let bulkDiscountTiers = cur.bulkDiscountTiers;
  if (body.bulkDiscountTiers !== undefined) {
    let parsed = body.bulkDiscountTiers;
    if (typeof parsed === "string") {
      try {
        parsed = JSON.parse(parsed);
      } catch (_err) {
        return { error: "Bulk discount tiers must be valid JSON." };
      }
    }
    if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > 10) {
      return { error: "Bulk discount tiers must be a list of 1 to 10 tiers." };
    }

    const cleanedTiers = [];
    for (const tier of parsed) {
      const minMeals = Number(tier && tier.minMeals);
      const discountPercent = Number(tier && tier.discountPercent);
      if (
        !Number.isInteger(minMeals) ||
        minMeals < 2 ||
        minMeals > 1000 ||
        !Number.isFinite(discountPercent) ||
        discountPercent <= 0 ||
        discountPercent > 90
      ) {
        return {
          error:
            "Each bulk tier needs a whole meal minimum (2-1000) and discount (0-90%).",
        };
      }
      cleanedTiers.push({
        minMeals,
        discountPercent: Math.round(discountPercent * 100) / 100,
      });
    }
    cleanedTiers.sort((a, b) => a.minMeals - b.minMeals);
    bulkDiscountTiers = cleanedTiers;

    !Number.isFinite(trustAlertThreshold) ||
    trustAlertThreshold < 0 ||
    trustAlertThreshold > 100
  ) {
    return { error: "Trust alert threshold must be between 0 and 100." };
 main
  }

  // Keep prices to two decimals so the dashboard never shows long fractions.
  const round = (value) => Math.round(value * 100) / 100;
  return {
    data: {
      minFoodPrice: round(minFoodPrice),
      maxFoodPrice: round(maxFoodPrice),
      weeklyPriceDropPercent: round(weeklyPriceDropPercent),
      likeNewFactor: round(likeNewFactor),
      goodFactor: round(goodFactor),
      fairFactor: round(fairFactor),
 feature/admin-dashboard-ratul
      platformFeePercent: round(platformFeePercent),
      lateFeePerDay: round(lateFeePerDay),
      lowTrustThreshold: round(lowTrustThreshold),
      sellerReportLimit,
      buyerNoShowLimit,
      buyerBlockDays,
      trustWeightRating: round(trustWeightRating),
      trustWeightCompleted: round(trustWeightCompleted),
      trustWeightUpheld: round(trustWeightUpheld),
      trustWeightMissed: round(trustWeightMissed),
      bulkDiscountTiers,
      paymentUnconfirmedDays,

      trustWeightRating: round(trustWeightRating),
      trustWeightCompleted: round(trustWeightCompleted),
      trustWeightReports: round(trustWeightReports),
      trustWeightMissed: round(trustWeightMissed),
      trustCompletedTarget,
      trustAlertThreshold: round(trustAlertThreshold),
 main
    },
  };
}

// ---------- Pages ----------
app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/login", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "login.html"));
});

app.get("/portal", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "portal.html"));
});

app.get("/seller/dashboard", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "seller-dashboard.html"));
});

app.get("/seller/books", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "seller-books.html"));
});

app.get("/books", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "books.html"));
});

app.get("/food", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "food.html"));
});

app.get("/profile", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "profile.html"));
});

app.get("/my-orders", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "my-orders.html"));
});

app.get("/admin/settings", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin-settings.html"));
});

app.get("/fairs/leaderboard", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "stall-leaderboard.html"));
});

app.get("/fairs/bookings", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "fair-bookings.html"));
});

app.get("/sellers/:id", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "seller-profile.html"));
});

app.get("/disputes", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "disputes-autoblock.html"));
});

app.get("/notifications", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "notifications.html"));
});

app.get("/wishlist", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "wishlist.html"));
});

app.get("/payments", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "payments.html"));
});

app.get("/admin/payments", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin-payments.html"));
});

app.get("/admin/dashboard", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin-dashboard.html"));
});

// ---------- Auth API ----------
// Create an account and log the user in.
app.post("/api/register", async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = cleanEmail(req.body.email);
    const password = String(req.body.password || "");
    // For now people can pick SELLER themselves. Later an admin will approve sellers.
    const role = req.body.role === "SELLER" ? "SELLER" : "STUDENT";

    if (!name || !email || !password) {
      return res
        .status(400)
        .json({ error: "Name, email and password are required." });
    }
    if (!email.includes("@")) {
      return res.status(400).json({ error: "Please enter a valid email." });
    }
    if (password.length < 6) {
      return res
        .status(400)
        .json({ error: "Password must be at least 6 characters." });
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res
        .status(409)
        .json({ error: "That email is already registered." });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { name, email, passwordHash, role },
    });

    req.session.user = publicUser(user);
    res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not create the account." });
  }
});

// Check the email and password, then start a session.
app.post("/api/login", async (req, res) => {
  try {
    const email = cleanEmail(req.body.email);
    const password = String(req.body.password || "");

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ error: "Incorrect email or password." });
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      return res.status(401).json({ error: "Incorrect email or password." });
    }

    req.session.user = publicUser(user);
    res.json({ user: publicUser(user) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not log in." });
  }
});

// Tell the browser who is logged in. Returns null when nobody is.
app.get("/api/me", async (req, res) => {
  if (!req.session.user) {
    return res.json({ user: null });
  }
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.session.user.id },
    });
    if (!user) {
      req.session = null;
      return res.json({ user: null });
    }
    req.session.user = publicUser(user);
    res.json({ user: req.session.user });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load your account." });
  }
});

// Save the logged-in student's allergen list (used for order warnings).
app.patch("/api/me", requireLogin, async (req, res) => {
  try {
    const allergens = readAllergenList(req.body.allergens);

    const user = await prisma.user.update({
      where: { id: req.session.user.id },
      data: { allergens },
    });

    req.session.user = publicUser(user);
    res.json({ user: publicUser(user) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not save your allergens." });
  }
});

// End the session.
app.post("/api/logout", (req, res) => {
  // cookie-session deletes the cookie when the session is set to null.
  req.session = null;
  res.json({ ok: true });
});

// ---------- Seller food API ----------
// All listings that belong to the logged-in seller.
app.get("/api/seller/foods", requireSeller, async (req, res) => {
  try {
    const foods = await prisma.foodListing.findMany({
      where: { sellerId: req.session.user.id },
      orderBy: { createdAt: "desc" },
    });
    res.json({ foods: foods.map(withStatus) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load your listings." });
  }
});

// Create a listing. The quantity left starts at the cap.
app.post("/api/seller/foods", requireSeller, async (req, res) => {
  try {
    const settings = await getSettings();
    const input = readFoodInput(req.body, settings);
    if (input.error) {
      return res.status(400).json({ error: input.error });
    }

    const food = await prisma.foodListing.create({
      data: {
        ...input.data,
        sellerId: req.session.user.id,
        quantityLeft: input.data.quantityCap,
        status: "OPEN",
      },
    });
    res.status(201).json({ food: withStatus(food) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not create the listing." });
  }
});

// Edit a listing. Only the owner can edit, and only while it is OPEN.
app.patch("/api/seller/foods/:id", requireSeller, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const listing = await prisma.foodListing.findUnique({ where: { id } });
    if (!listing || listing.sellerId !== req.session.user.id) {
      return res.status(404).json({ error: "Listing not found." });
    }
    if (listingStatus(listing) !== "OPEN") {
      return res
        .status(400)
        .json({ error: "Closed listings cannot be edited." });
    }

    const input = readFoodInput(req.body, await getSettings());
    if (input.error) {
      return res.status(400).json({ error: input.error });
    }

    const food = await prisma.foodListing.update({
      where: { id },
      data: {
        ...input.data,
        // Keep the remaining quantity between 0 and the new cap.
        quantityLeft: Math.min(listing.quantityLeft, input.data.quantityCap),
      },
    });
    res.json({ food: withStatus(food) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update the listing." });
  }
});

// Close a listing before its cutoff.
app.patch("/api/seller/foods/:id/close", requireSeller, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const listing = await prisma.foodListing.findUnique({ where: { id } });
    if (!listing || listing.sellerId !== req.session.user.id) {
      return res.status(404).json({ error: "Listing not found." });
    }
    if (listingStatus(listing) !== "OPEN") {
      return res.status(400).json({ error: "This listing is already closed." });
    }

    const food = await prisma.foodListing.update({
      where: { id },
      data: { status: "CLOSED" },
    });
    res.json({ food: withStatus(food) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not close the listing." });
  }
});

// Public food search. Anyone can browse; no login needed.
app.get("/api/foods", async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    const category = String(req.query.category || "").toUpperCase();
    const pickupPoint = String(req.query.pickupPoint || "").trim();
    const allergen = String(req.query.allergen || "")
      .trim()
      .toLowerCase();
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
    const halalOnly = req.query.halal === "true";
    const vegOnly = req.query.veg === "true";

    const pickupFrom = req.query.pickupFrom
      ? new Date(req.query.pickupFrom)
      : null;
    const pickupTo = req.query.pickupTo ? new Date(req.query.pickupTo) : null;

    // Closed listings and listings past their cutoff are not shown.
    const where = {
      status: "OPEN",
      orderCutoff: { gt: new Date() },
    };

    if (q) {
      where.name = { contains: q, mode: "insensitive" };
    }

    if (FOOD_CATEGORIES.includes(category)) {
      where.category = category;
    }

    if (pickupPoint) {
      where.pickupPoint = { contains: pickupPoint, mode: "insensitive" };
    }

    if (Number.isFinite(minPrice) || Number.isFinite(maxPrice)) {
      where.price = {};
      if (Number.isFinite(minPrice)) where.price.gte = minPrice;
      if (Number.isFinite(maxPrice)) where.price.lte = maxPrice;
    }

    if (halalOnly) where.isHalal = true;
    if (vegOnly) where.isVeg = true;

    // Leave out anything that contains the allergen the student picked.
    if (ALLERGENS.includes(allergen)) {
      where.NOT = { allergens: { has: allergen } };
    }

    // Keep listings whose pickup window overlaps the requested time range.
    if (pickupFrom && !Number.isNaN(pickupFrom.getTime())) {
      where.pickupEnd = { gte: pickupFrom };
    }
    if (pickupTo && !Number.isNaN(pickupTo.getTime())) {
      where.pickupStart = { lte: pickupTo };
    }

    const foods = await prisma.foodListing.findMany({
      where,
      orderBy: { pickupStart: "asc" },
      include: {
        seller: {
          select: {
            id: true,
            name: true,
            trustScore: true,
            averageRating: true,
            ratingCount: true,
          },
        },
      },
    });

    // Sold-out listings stay visible so students can see them marked Sold Out.
    res.json({ foods: foods.map(withStatus) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load the food listings." });
  }
});

// ---------- Food order API ----------

// Six random digits for the handover code.
function makeHandoverCode() {
  return String(crypto.randomInt(100000, 1000000));
}

// The shape of an order that is safe to send to the browser.
function publicOrder(order) {
  return {
    id: order.id,
    itemName: order.itemName,
    quantity: order.quantity,
    unitPrice: order.unitPrice,
    totalAmount: order.totalAmount,
    platformFee: order.platformFee,
    handoverCode: order.handoverCode,
    status: order.status,
    pickupStart: order.pickupStart,
    pickupEnd: order.pickupEnd,
    placedAt: order.placedAt,
    completedAt: order.completedAt,
    noShowAt: order.noShowAt,
    rating: order.rating || null,
    student: order.student
      ? {
          id: order.student.id,
          name: order.student.name,
          email: order.student.email,
        }
      : undefined,
    seller: order.seller
      ? {
          id: order.seller.id,
          name: order.seller.name,
          trustScore: order.seller.trustScore ?? null,
          averageRating: order.seller.averageRating ?? 0,
          ratingCount: order.seller.ratingCount ?? 0,
        }
      : undefined,
    foodListing: order.foodListing
      ? {
          photoUrl: order.foodListing.photoUrl,
          pickupPoint: order.foodListing.pickupPoint,
        }
      : undefined,
  };
}

// Place a pre-order. The stock is taken in the same transaction, so two
// students cannot buy the last portion at the same time.
app.post("/api/orders", requireLogin, async (req, res) => {
  try {
    const foodListingId = Number(req.body.foodListingId);
    const quantity = Number(req.body.quantity);

    if (
      !Number.isInteger(foodListingId) ||
      !Number.isInteger(quantity) ||
      quantity < 1
    ) {
      return res
        .status(400)
        .json({ error: "Choose an item and a whole quantity." });
    }

    const listing = await prisma.foodListing.findUnique({
      where: { id: foodListingId },
    });

    if (!listing) {
      return res
        .status(404)
        .json({ error: "That food listing no longer exists." });
    }

    if (listing.sellerId === req.session.user.id) {
      return res.status(400).json({ error: "You cannot order your own food." });
    }

    if (listingStatus(listing) !== "OPEN") {
      return res
        .status(400)
        .json({ error: "This listing is closed or sold out." });
    }

    if (quantity > listing.maxPerOrder) {
      return res.status(400).json({
        error: `You can order at most ${listing.maxPerOrder} per order.`,
      });
    }

    // A student who missed pickups is blocked from ordering for a while.
    const student = await prisma.user.findUnique({
      where: { id: req.session.user.id },
    });

    if (student.blockedUntil && student.blockedUntil > new Date()) {
      return res.status(403).json({
        error:
          "Your account is blocked from ordering until " +
          new Date(student.blockedUntil).toLocaleString() +
          ".",
      });
    }

    const settings = await getSettings();
    const totalAmount = roundMoney(quantity * listing.price);
    const platformFee = roundMoney(
      (totalAmount * (settings.platformFeePercent ?? 5)) / 100,
    );

    // Retry only if the 6-digit code happens to be taken already.
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const order = await prisma.$transaction(async (tx) => {
          const taken = await tx.foodListing.updateMany({
            where: {
              id: listing.id,
              status: "OPEN",
              quantityLeft: { gte: quantity },
              orderCutoff: { gt: new Date() },
            },
            data: { quantityLeft: { decrement: quantity } },
          });

          if (taken.count === 0) {
            return null;
          }

          return tx.foodOrder.create({
            data: {
              studentId: student.id,
              sellerId: listing.sellerId,
              foodListingId: listing.id,
              itemName: listing.name,
              quantity,
              unitPrice: listing.price,
              totalAmount,
              platformFee,
              handoverCode: makeHandoverCode(),
              status: "PLACED",
              pickupStart: listing.pickupStart,
              pickupEnd: listing.pickupEnd,
            },
            include: { seller: { select: { id: true, name: true } } },
          });
        });

        if (!order) {
          return res.status(409).json({
            error: "Sorry, not enough portions left. Try a smaller quantity.",
          });
        }

        await notify({
          userId: student.id,
          category: "ORDER_CONFIRMATION",
          title: `Order placed: ${order.itemName}`,
          message: `${order.quantity}x ${order.itemName} (${order.totalAmount} BDT). Handover code: ${order.handoverCode}.`,
          dedupeKey: `food-order-placed:${order.id}`,
          emailQueued: true,
        });

        await notify({
          userId: listing.sellerId,
          category: "NEW_ORDER",
          title: `New food order: ${order.itemName}`,
          message: `${student.name} pre-ordered ${order.quantity}x ${order.itemName} (${order.totalAmount} BDT).`,
          dedupeKey: `food-order-new:${order.id}`,
          emailQueued: true,
        });

        return res.status(201).json({ order: publicOrder(order) });
      } catch (error) {
        if (error.code === "P2002") continue;
        throw error;
      }
    }

    res
      .status(500)
      .json({ error: "Could not create the order. Please try again." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not place the order." });
  }
});

function publicRating(rating) {
  return {
    id: rating.id,
    stars: rating.stars,
    comment: rating.comment || "",
    createdAt: rating.createdAt,
  };
}

// Food orders do not have a direct relation to Rating (ratings also cover
// rentals later), so attach them by order type and order id.
async function attachFoodRatings(orders, filter = {}) {
  const ids = orders.map((order) => order.id);
  if (ids.length === 0) return orders;

  const ratings = await prisma.rating.findMany({
    where: { orderType: "FOOD", orderId: { in: ids }, ...filter },
  });
  const byOrder = new Map(
    ratings.map((rating) => [rating.orderId, publicRating(rating)]),
  );
  return orders.map((order) => ({
    ...order,
    rating: byOrder.get(order.id) || null,
  }));
}

// The logged-in student's own orders, newest first.
app.get("/api/my-orders", requireLogin, async (req, res) => {
  try {
    const orders = await prisma.foodOrder.findMany({
      where: { studentId: req.session.user.id },
      orderBy: { placedAt: "desc" },
      include: {
        seller: {
          select: {
            id: true,
            name: true,
            trustScore: true,
            averageRating: true,
            ratingCount: true,
          },
        },
        foodListing: { select: { photoUrl: true, pickupPoint: true } },
      },
    });

    const withRatings = await attachFoodRatings(orders, {
      raterId: req.session.user.id,
    });
    res.json({ orders: withRatings.map(publicOrder) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load your orders." });
  }
});

// Cancel an order before the pickup window starts and put the stock back.
app.patch("/api/orders/:id/cancel", requireLogin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const order = await prisma.foodOrder.findUnique({ where: { id } });

    if (!order || order.studentId !== req.session.user.id) {
      return res.status(404).json({ error: "Order not found." });
    }

    if (order.status !== "PLACED") {
      return res.status(400).json({
        error: "Only orders that are still waiting can be cancelled.",
      });
    }

    if (new Date(order.pickupStart) <= new Date()) {
      return res.status(400).json({
        error:
          "The pickup window has started, so this order cannot be cancelled.",
      });
    }

    await prisma.$transaction([
      prisma.foodOrder.update({ where: { id }, data: { status: "CANCELLED" } }),
      prisma.foodListing.update({
        where: { id: order.foodListingId },
        data: { quantityLeft: { increment: order.quantity } },
      }),
    ]);

    res.json({ ok: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not cancel the order." });
  }
});

// Every order that belongs to the logged-in seller.
app.get("/api/seller/orders", requireSeller, async (req, res) => {
  try {
    const orders = await prisma.foodOrder.findMany({
      where: { sellerId: req.session.user.id },
      orderBy: { pickupStart: "asc" },
      include: {
        student: { select: { id: true, name: true, email: true } },
        foodListing: { select: { photoUrl: true, pickupPoint: true } },
      },
    });

    const withRatings = await attachFoodRatings(orders);
    res.json({ orders: withRatings.map(publicOrder) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load the orders." });
  }
});

// The seller types the student's 6-digit code at handover.
app.patch("/api/seller/orders/:id/verify", requireSeller, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const code = String(req.body.code || "").trim();

    const order = await prisma.foodOrder.findUnique({ where: { id } });

    if (!order || order.sellerId !== req.session.user.id) {
      return res.status(404).json({ error: "Order not found." });
    }

    if (order.status !== "PLACED") {
      return res
        .status(400)
        .json({ error: "This order is already completed or closed." });
    }

    if (!/^\d{6}$/.test(code)) {
      return res
        .status(400)
        .json({ error: "Enter the 6-digit handover code." });
    }

    if (code !== order.handoverCode) {
      return res
        .status(400)
        .json({ error: "That code does not match this order." });
    }

    const completed = await prisma.foodOrder.update({
      where: { id },
      data: { status: "COMPLETED", completedAt: new Date() },
    });

    await refreshSellerTrust(order.sellerId);
    res.json({ order: publicOrder(completed) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not complete the order." });
  }
});

// The student never collected. Counts towards the buyer no-show block.
app.patch("/api/seller/orders/:id/no-show", requireSeller, async (req, res) => {
  try {
    const id = Number(req.params.id);

    const order = await prisma.foodOrder.findUnique({ where: { id } });

    if (!order || order.sellerId !== req.session.user.id) {
      return res.status(404).json({ error: "Order not found." });
    }

    if (order.status !== "PLACED") {
      return res
        .status(400)
        .json({ error: "This order is already completed or closed." });
    }

    if (new Date(order.pickupEnd) > new Date()) {
      return res.status(400).json({
        error: "You can only mark a no-show after the pickup window ends.",
      });
    }

    const settings = await getSettings();

    const result = await prisma.$transaction(async (tx) => {
      const student = await tx.user.findUnique({
        where: { id: order.studentId },
      });

      const missedCount = (student.missedPickupCount || 0) + 1;
      const limit = settings.buyerNoShowLimit ?? 3;
      const blockDays = settings.buyerBlockDays ?? 7;

      const blockedUntil =
        missedCount >= limit
          ? new Date(Date.now() + blockDays * 24 * 60 * 60 * 1000)
          : student.blockedUntil;

      const updated = await tx.foodOrder.update({
        where: { id },
        data: { status: "NO_SHOW", noShowAt: new Date() },
      });

      await tx.noShowLog.create({
        data: {
          studentId: student.id,
          orderRef: `ORDER-${order.id}`,
          recordedBy: order.sellerId,
        },
      });

      await tx.user.update({
        where: { id: student.id },
        data: { missedPickupCount: missedCount, blockedUntil },
      });

      return { order: updated, student, missedCount, limit, blockedUntil };
    });

    await refreshSellerTrustIfSellerLike(result.student.id);

    // Same log table the dispute feature uses for its emails.
    const reason =
      result.missedCount >= result.limit
        ? `Your account is blocked from ordering until ${new Date(
            result.blockedUntil,
          ).toLocaleString()} after ${result.missedCount} missed pickups.`
        : `You have missed ${result.missedCount} pickup(s).`;

    await prisma.notificationLog.create({
      data: {
        userId: result.student.id,
        emailTo: result.student.email,
        subject: "CampusBazaar: pickup missed",
        body: `Hello ${result.student.name},\n\nOrder ORDER-${order.id} was not collected during the pickup window.\n\n${reason}`,
      },
    });

    res.json({ order: publicOrder(result.order) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not record the no-show." });
  }
});

// ---------- Seller ratings, trust score & public seller profile ----------

function readRatingInput(body) {
  const stars = Number(body.stars);
  const comment = String(body.comment || "").trim();

  if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
    return { error: "Choose a rating from 1 to 5 stars." };
  }
  if (comment.length > 500) {
    return { error: "Comment must be 500 characters or fewer." };
  }
  return { stars, comment: comment || null };
}

async function saveFoodOrderRating(req, res, orderId) {
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return res.status(400).json({ error: "Invalid order id." });
  }

  const order = await prisma.foodOrder.findUnique({ where: { id: orderId } });

  if (!order || order.studentId !== req.session.user.id) {
    return res.status(404).json({ error: "Order not found." });
  }
  if (order.status !== "COMPLETED") {
    return res.status(400).json({
      error: "You can rate the seller only after the order is completed.",
    });
  }

  const input = readRatingInput(req.body);
  if (input.error) return res.status(400).json({ error: input.error });

  const existing = await prisma.rating.findUnique({
    where: { orderType_orderId: { orderType: "FOOD", orderId: order.id } },
  });
  if (existing) {
    return res
      .status(409)
      .json({ error: "This completed transaction has already been rated." });
  }

  const rating = await prisma.rating.create({
    data: {
      raterId: req.session.user.id,
      sellerId: order.sellerId,
      orderType: "FOOD",
      orderId: order.id,
      stars: input.stars,
      comment: input.comment,
    },
  });

  const trust = await refreshSellerTrust(order.sellerId);
  res.status(201).json({
    rating: publicRating(rating),
    sellerTrust: {
      averageRating: trust.averageRating,
      ratingCount: trust.ratingCount,
      trustScore: trust.trustScore,
    },
  });
}

async function saveRentalRating(req, res, rentalId) {
  if (!Number.isInteger(rentalId) || rentalId <= 0) {
    return res.status(400).json({ error: "Invalid rental id." });
  }

  const rental = await prisma.bookRental.findUnique({ where: { id: rentalId } });

  if (!rental || rental.renterId !== req.session.user.id) {
    return res.status(404).json({ error: "Rental not found." });
  }
  if (rental.status !== "RETURNED") {
    return res.status(400).json({
      error: "You can rate the owner only after the rental is returned.",
    });
  }

  const input = readRatingInput(req.body);
  if (input.error) return res.status(400).json({ error: input.error });

  const existing = await prisma.rating.findUnique({
    where: { orderType_orderId: { orderType: "RENTAL", orderId: rental.id } },
  });
  if (existing) {
    return res
      .status(409)
      .json({ error: "This completed transaction has already been rated." });
  }

  const rating = await prisma.rating.create({
    data: {
      raterId: req.session.user.id,
      sellerId: rental.ownerId,
      orderType: "RENTAL",
      orderId: rental.id,
      stars: input.stars,
      comment: input.comment,
    },
  });

  const trust = await refreshSellerTrust(rental.ownerId);
  res.status(201).json({
    rating: publicRating(rating),
    sellerTrust: {
      averageRating: trust.averageRating,
      ratingCount: trust.ratingCount,
      trustScore: trust.trustScore,
    },
  });
}

// Rate the seller after a food order is completed.
app.post("/api/orders/:id/rating", requireLogin, async (req, res) => {
  try {
    await saveFoodOrderRating(req, res, Number(req.params.id));
  } catch (error) {
    if (error.code === "P2002") {
      return res
        .status(409)
        .json({ error: "This completed transaction has already been rated." });
    }
    console.error(error);
    res.status(500).json({ error: "Could not save the rating." });
  }
});

// Generic rating endpoint for other completed transactions (rentals today).
app.post("/api/ratings", requireLogin, async (req, res) => {
  try {
    const orderType = String(req.body.orderType || "FOOD").toUpperCase();
    const orderId = Number(req.body.orderId);

    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({ error: "A valid transaction id is required." });
    }

    if (orderType === "FOOD") {
      return await saveFoodOrderRating(req, res, orderId);
    }
    if (orderType === "RENTAL") {
      return await saveRentalRating(req, res, orderId);
    }
    return res.status(400).json({
      error: "Ratings are available for completed food orders and returned rentals.",
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res
        .status(409)
        .json({ error: "This completed transaction has already been rated." });
    }
    console.error(error);
    res.status(500).json({ error: "Could not save the rating." });
  }
});

// Public seller profile with average rating, trust score and recent reviews.
app.get("/api/sellers/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid seller id." });
    }

    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, role: true, isSuspended: true },
    });
    if (!user) return res.status(404).json({ error: "Seller not found." });

    const trust = await refreshSellerTrust(id, { notify: false });

    const [ratings, foods, books] = await Promise.all([
      prisma.rating.findMany({
        where: { sellerId: id },
        orderBy: { createdAt: "desc" },
        take: 20,
        include: { rater: { select: { id: true, name: true } } },
      }),
      prisma.foodListing.findMany({
        where: { sellerId: id, status: "OPEN", orderCutoff: { gt: new Date() } },
        orderBy: { pickupStart: "asc" },
      }),
      prisma.bookListing.findMany({
        where: { sellerId: id, status: "OPEN" },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    res.json({
      seller: {
        id: user.id,
        name: user.name,
        role: user.role,
        isSuspended: user.isSuspended,
        averageRating: trust.averageRating,
        ratingCount: trust.ratingCount,
        trustScore: trust.trustScore,
        completedOrders: trust.completedOrders,
        upheldReports: trust.upheldReports,
        missedPickups: trust.missedPickups,
      },
      ratings: ratings.map((rating) => ({
        id: rating.id,
        stars: rating.stars,
        comment: rating.comment || "",
        createdAt: rating.createdAt,
        rater: { id: rating.rater.id, name: rating.rater.name },
      })),
      foods: foods.map(withStatus),
      books: await Promise.all(books.map(applyWeeklyDrops)),
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load the seller profile." });
  }
});

// Admin view of every seller's trust score and recent threshold alerts.
app.get("/api/admin/trust", requireAdmin, async (_req, res) => {
  try {
    const stats = await refreshAllSellersTrust({ notify: true });
    const users = await prisma.user.findMany({
      where: { id: { in: stats.map((item) => item.sellerId) } },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isSuspended: true,
        trustAlertSentAt: true,
        trustUpdatedAt: true,
      },
    });
    const byId = new Map(users.map((user) => [user.id, user]));
    const sellers = stats
      .map((item) => {
        const user = byId.get(item.sellerId);
        return user
          ? {
              ...user,
              averageRating: item.averageRating,
              ratingCount: item.ratingCount,
              completedOrders: item.completedOrders,
              upheldReports: item.upheldReports,
              missedPickups: item.missedPickups,
              trustScore: item.trustScore,
              threshold: item.threshold,
              belowThreshold: item.trustScore < item.threshold,
            }
          : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.trustScore - b.trustScore);

    const alerts = await prisma.notificationLog.findMany({
      where: { subject: { contains: "trust score", mode: "insensitive" } },
      orderBy: { sentAt: "desc" },
      take: 20,
    });

    const settings = await getTrustSettings();
    res.json({ sellers, alerts, settings });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load seller trust overview." });
  }
});

// Admin approves or removes a club representative account.
app.get("/api/admin/club-reps", requireAdmin, async (_req, res) => {
  try {
    const users = await prisma.user.findMany({
      where: { role: { not: "ADMIN" } },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        clubName: true,
        clubRepApproved: true,
      },
    });
    res.json({ users });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load users." });
  }
});

app.patch("/api/admin/club-reps/:userId", requireAdmin, async (req, res) => {
  try {
    const userId = Number(req.params.userId);
    const approved = req.body.approved === true || req.body.approved === "true";
    const clubName = String(req.body.clubName || "").trim();

    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: "Invalid user id." });
    }
    if (approved && (clubName.length < 2 || clubName.length > 80)) {
      return res
        .status(400)
        .json({ error: "Club name must be 2 to 80 characters." });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(404).json({ error: "User not found." });
    if (user.role === "ADMIN") {
      return res
        .status(400)
        .json({ error: "Admin accounts cannot be club representatives." });
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        clubRepApproved: approved,
        clubName: clubName || user.clubName || null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        clubName: true,
        clubRepApproved: true,
      },
    });

    res.json({ user: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update club representative." });
  }
});

// ---------- Book listing API ----------
// The seller's own books, with any weekly drops applied first.
app.get("/api/seller/books", requireSeller, async (req, res) => {
  try {
    const books = await prisma.bookListing.findMany({
      where: { sellerId: req.session.user.id },
      orderBy: { createdAt: "desc" },
    });
    res.json({ books: await Promise.all(books.map(applyWeeklyDrops)) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load your book listings." });
  }
});

// Create a book listing. Prices start dropping one week from now.
app.post("/api/seller/books", requireSeller, async (req, res) => {
  try {
    const settings = await getSettings();
    const input = readBookInput(req.body, settings);
    if (input.error) {
      return res.status(400).json({ error: input.error });
    }

    const book = await prisma.bookListing.create({
      data: {
        ...input.data,
        sellerId: req.session.user.id,
        currentPrice: input.data.askingPrice,
        weeklyDropPercent: settings.weeklyPriceDropPercent,
        nextPriceDropAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        status: "OPEN",
      },
    });
 feature/disputes-autoblock-Faria


    await notifyWishlistMatchesForBook(book);

 main
    res.status(201).json({ book });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not create the book listing." });
  }
});

// Edit a book. Only the owner can edit, and only while it is OPEN.
app.patch("/api/seller/books/:id", requireSeller, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const listing = await prisma.bookListing.findUnique({ where: { id } });
    if (!listing || listing.sellerId !== req.session.user.id) {
      return res.status(404).json({ error: "Book listing not found." });
    }
    if (listing.status !== "OPEN") {
      return res
        .status(400)
        .json({ error: "Closed listings cannot be edited." });
    }

    const settings = await getSettings();
    const input = readBookInput(req.body, settings);
    if (input.error) {
      return res.status(400).json({ error: input.error });
    }

    const askingChanged = input.data.askingPrice !== listing.askingPrice;
    // A new asking price restarts the weekly countdown. Otherwise the floor
    // can only lift the current price, never lower it.
    const currentPrice = askingChanged
      ? input.data.askingPrice
      : Math.max(listing.currentPrice, input.data.floorPrice);
    const nextPriceDropAt = askingChanged
      ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      : listing.nextPriceDropAt;

    const book = await prisma.bookListing.update({
      where: { id },
      data: {
        ...input.data,
        currentPrice,
        nextPriceDropAt,
      },
    });

    if (currentPrice !== listing.currentPrice) {
      await prisma.priceChange.create({
        data: {
          bookListingId: id,
          oldPrice: listing.currentPrice,
          newPrice: currentPrice,
        },
      });
    }

    res.json({ book });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update the book listing." });
  }
});

// Close a book listing early.
app.patch("/api/seller/books/:id/close", requireSeller, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const listing = await prisma.bookListing.findUnique({ where: { id } });
    if (!listing || listing.sellerId !== req.session.user.id) {
      return res.status(404).json({ error: "Book listing not found." });
    }
    if (listing.status !== "OPEN") {
      return res.status(400).json({ error: "This listing is already closed." });
    }

    const book = await prisma.bookListing.update({
      where: { id },
      data: { status: "CLOSED", nextPriceDropAt: null },
    });
    res.json({ book });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not close the book listing." });
  }
});

// Public list of open and reserved books. Anyone can browse; no login needed.
app.get("/api/books", async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    const courseCode = String(req.query.courseCode || "").trim();
    const condition = String(req.query.condition || "").toUpperCase();
    const type = String(req.query.type || "").toUpperCase();
    const pickup = String(
      req.query.pickup || req.query.pickupPoint || ""
    ).trim();
    const sort = String(req.query.sort || "newest").trim().toLowerCase();

 feature/disputes-autoblock-Faria
    const where = { status: "OPEN" };

    const hasMin = req.query.minPrice !== "" && req.query.minPrice != null;
    const hasMax = req.query.maxPrice !== "" && req.query.maxPrice != null;
    const minPrice = hasMin ? Number(req.query.minPrice) : null;
    const maxPrice = hasMax ? Number(req.query.maxPrice) : null;

    const where = { status: { in: ["OPEN", "RESERVED"] } };

 main
    if (BOOK_CONDITIONS.includes(condition)) {
      where.condition = condition;
    }
    if (BOOK_TYPES.includes(type)) {
      where.itemType = type;
    }
    if (courseCode) {
      where.courseCode = { contains: courseCode, mode: "insensitive" };
    }
    if (q) {
      where.title = { contains: q, mode: "insensitive" };
    }

    if (pickup) {
      where.pickupPoint = { contains: pickup, mode: "insensitive" };
    }

    const rawBooks = await prisma.bookListing.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        seller: {
          select: {
            id: true,
            name: true,
            trustScore: true,
            averageRating: true,
            ratingCount: true,
          },
        },
        _count: { select: { priceChanges: true } },
      },
    });

    let books = await Promise.all(rawBooks.map(applyWeeklyDrops));

    if (minPrice !== null && Number.isFinite(minPrice)) {
      books = books.filter((b) => b.currentPrice >= minPrice);
    }
    if (maxPrice !== null && Number.isFinite(maxPrice)) {
      books = books.filter((b) => b.currentPrice <= maxPrice);
    }

    if (sort === "price_asc") {
      books.sort((a, b) => a.currentPrice - b.currentPrice);
    } else if (sort === "price_desc") {
      books.sort((a, b) => b.currentPrice - a.currentPrice);
    } else if (sort === "discount_desc") {
      books.sort(
        (a, b) =>
          b.askingPrice - b.currentPrice - (a.askingPrice - a.currentPrice)
      );
    }

    const viewerId = req.session?.user?.id || null;
    const safeBooks = books.map((book) => ({
      ...book,
      handoverCode:
        viewerId && book.reservedById === viewerId ? book.handoverCode : null,
    }));

    res.json({ books: safeBooks });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load the books." });
  }
});

// ---------- Platform settings API ----------
// Public numbers the listing forms need (price limits and price-drop rules).
app.get("/api/settings", async (_req, res) => {
  try {
    res.json({ settings: publicSettings(await getSettings()) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load the settings." });
  }
});

// The admin reads the saved settings here.
app.get("/api/admin/settings", requireAdmin, async (_req, res) => {
  try {
    res.json({ settings: publicSettings(await getSettings()) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load the settings." });
  }
});

// Save new limits. Only new listings and new payment tasks are checked against them.
app.patch("/api/admin/settings", requireAdmin, async (req, res) => {
  try {
    const current = await getSettings();
    const input = readSettingsInput(req.body, current);
    if (input.error) {
      return res.status(400).json({ error: input.error });
    }

    const settings = await prisma.platformSetting.upsert({
      where: { id: 1 },
      update: input.data,
      create: { id: 1, ...input.data },
    });
 feature/disputes-autoblock-Faria


    // Trust weights or the alert threshold may have changed, so refresh
    // every seller score now and alert admins if someone is below the line.
    await refreshAllSellersTrust({ notify: true });

 main
    res.json({ settings: publicSettings(settings) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not save the settings." });
  }
});

 feature/disputes-autoblock-Faria
// ---------- Feature: Reports, Disputes & Auto-Blocking ----------
app.use("/api/disputes", require("./routes/disputes-autoblock"));
app.get("/disputes", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "disputes-autoblock.html"));
});

// ---------- Feature: Live Stall Sales & Leaderboard (Faria) ----------
app.use("/api/fairs", require("./routes/stall-leaderboard"));
// ---------- Feature: Fair Setup & Stall Booking Calendar ----------
app.use("/api/fairs", require("./routes/fair-bookings"));

// ---------- Feature: Reports, Disputes & Auto-Blocking (Faria) ----------
app.use("/api/disputes", require("./routes/disputes-autoblock"));

// ---------- Mount Hook: Branch 1 (Book Rental & Return Tracking) ----------
app.use("/api/rentals", require("./routes/faria-rentals"));

// ---------- Mount Hook: Branch 2 (Swap Requests & Chain Matching) ----------


// ---------- Feature: Notifications (Ratul) ----------
app.use("/api/notifications", require("./routes/notifications"));

// ---------- Feature: Search, Wishlist & Need Board (Ratul) ----------
app.use("/api", require("./routes/search-wishlist"));

// ---------- Feature: Payment Tracker & Ledger (Ratul) ----------
app.use("/api", require("./routes/payment-tracker"));

// ---------- Feature: Admin Dashboard & Analytics (Ratul) ----------
app.use("/api/admin", require("./routes/admin-dashboard"));

// ---------- Health check ----------
 main

// ---------- Health check ----------
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "CampusBazaar" });
});

 feature/disputes-autoblock-Faria
app.listen(PORT, () => {
  console.log(`CampusBazaar running at http://localhost:${PORT}`);
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`CampusBazaar running at http://localhost:${PORT}`);
  });
}

module.exports = app;
 main
