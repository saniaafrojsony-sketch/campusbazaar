require("dotenv").config();

const express = require("express");
const path = require("path");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const prisma = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;

// Used until the admin saves settings (and as a safety net if the row is missing).
const DEFAULT_SETTINGS = {
  minFoodPrice: 20,
  maxFoodPrice: 500,
  weeklyPriceDropPercent: 10,
  likeNewFactor: 0.75,
  goodFactor: 0.6,
  fairFactor: 0.4,
};

// ---------- Middleware ----------

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.use(
  session({
    secret: process.env.SESSION_SECRET || "dev-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 24 * 7, // one week
    },
  })
);

app.use(express.static(path.join(__dirname, "public")));

// ---------- Small helpers ----------

function cleanEmail(value) {
  return String(value || "").trim().toLowerCase();
}

// Never send the password hash to the browser.
function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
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
  return {
    minFoodPrice: settings.minFoodPrice,
    maxFoodPrice: settings.maxFoodPrice,
    weeklyPriceDropPercent: settings.weeklyPriceDropPercent,
    likeNewFactor: settings.likeNewFactor,
    goodFactor: settings.goodFactor,
    fairFactor: settings.fairFactor,
  };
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

// Read and check the listing form. Returns { data } or { error }.
function readFoodInput(body, settings) {
  const name = String(body.name || "").trim();
  const photoUrl = String(body.photoUrl || "").trim();
  const allergens = String(body.allergens || "").trim();

  const price = Number(body.price);
  const quantityCap = Number(body.quantityCap);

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

  if (photoUrl && !/^https?:\/\//i.test(photoUrl) && !photoUrl.startsWith("/")) {
    return { error: "Photo URL must start with http:// or https://." };
  }

  if (allergens.length > 200) {
    return { error: "Allergens list is too long (max 200 characters)." };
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
      allergens: allergens || null,
      isHalal: toBool(body.isHalal),
      isVeg: toBool(body.isVeg),
      orderCutoff,
      pickupStart,
      pickupEnd,
    },
  };
}

// Read and check the admin settings form. Returns { data } or { error }.
function readSettingsInput(body) {
  const minFoodPrice = Number(body.minFoodPrice);
  const maxFoodPrice = Number(body.maxFoodPrice);
  const weeklyPriceDropPercent = Number(body.weeklyPriceDropPercent);
  const likeNewFactor = Number(body.likeNewFactor);
  const goodFactor = Number(body.goodFactor);
  const fairFactor = Number(body.fairFactor);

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

app.get("/admin/settings", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin-settings.html"));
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
app.get("/api/me", (req, res) => {
  res.json({ user: req.session.user || null });
});

// End the session.
app.post("/api/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("connect.sid");
    res.json({ ok: true });
  });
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

// Save new limits. Only new listings are checked against them.
app.patch("/api/admin/settings", requireAdmin, async (req, res) => {
  try {
    const input = readSettingsInput(req.body);
    if (input.error) {
      return res.status(400).json({ error: input.error });
    }

    const settings = await prisma.platformSetting.upsert({
      where: { id: 1 },
      update: input.data,
      create: { id: 1, ...input.data },
    });

    res.json({ settings: publicSettings(settings) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not save the settings." });
  }
});

// ---------- Health check ----------

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "CampusBazaar" });
});

app.listen(PORT, () => {
  console.log(`CampusBazaar running at http://localhost:${PORT}`);
});
