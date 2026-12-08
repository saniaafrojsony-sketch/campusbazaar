const express = require("express");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const modules = [
  {
    id: "food",
    name: "Food",
    icon: "🍛",
    badge: "Module 1",
    description: "Daily menus, pre-orders, stock limits and handover codes.",
    path: "/portal/food",
    accent: "from-orange-500/25 via-amber-500/10 to-transparent",
    next: ["Seller dashboard", "Daily menu listing", "Food search and pre-order"],
  },
  {
    id: "marketplace",
    name: "Books & Items",
    icon: "📚",
    badge: "Module 2",
    description: "Course-linked listings, wishlists and the Campus Need Board.",
    path: "/portal/marketplace",
    accent: "from-sky-500/25 via-cyan-500/10 to-transparent",
    next: ["Book/item listings", "Search and wishlist", "Wanted item requests"],
  },
  {
    id: "swaps",
    name: "Swaps & Rentals",
    icon: "🔁",
    badge: "Module 2",
    description: "Two-way and three-way swaps, plus book rental tracking.",
    path: "/portal/swaps",
    accent: "from-violet-500/25 via-fuchsia-500/10 to-transparent",
    next: ["Swap request posts", "Chain matching", "Rental due dates"],
  },
  {
    id: "fairs",
    name: "Club Fairs",
    icon: "🎪",
    badge: "Module 2",
    description: "Stall booking, stall menus and live sales.",
    path: "/portal/fairs",
    accent: "from-emerald-500/25 via-teal-500/10 to-transparent",
    next: ["Fair setup", "Stall booking calendar", "Stall pre-orders"],
  },
  {
    id: "payments",
    name: "Payments",
    icon: "💳",
    badge: "Module 3",
    description: "Escrow tracker, transaction ledger and payout reports.",
    path: "/portal/payments",
    accent: "from-rose-500/25 via-pink-500/10 to-transparent",
    next: ["Payment tracker", "Transaction ledger", "Payout reports"],
  },
  {
    id: "admin",
    name: "Admin",
    icon: "🛡️",
    badge: "Module 3",
    description: "Approvals, disputes, analytics and platform settings.",
    path: "/portal/admin",
    accent: "from-indigo-500/25 via-blue-500/10 to-transparent",
    next: ["Seller and club approvals", "Dispute handling", "Platform settings"],
  },
];

const stats = [
  { label: "Active listings", value: "24", hint: "+6 this week" },
  { label: "Open orders", value: "08", hint: "3 pickups today" },
  { label: "Swap matches", value: "03", hint: "1 chain ready" },
  { label: "Club fairs", value: "02", hint: "Next: Dec 12" },
];

const notices = [
  "Portal shell is live. Feature modules will plug in here.",
  "Use the sidebar to preview each module area.",
];

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "CampusBazaar API",
    time: new Date().toISOString(),
  });
});

app.get("/api/portal", (_req, res) => {
  res.json({
    service: "CampusBazaar API",
    status: "ok",
    stats,
    modules,
    notices,
  });
});

app.use((req, res) => {
  res.status(404).json({ error: "Route not found", path: req.path });
});

app.listen(PORT, () => {
  console.log(`CampusBazaar API running at http://localhost:${PORT}`);
});
