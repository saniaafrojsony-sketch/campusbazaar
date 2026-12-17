// ONE entry point for all of my features.
// server.js calls this once:   require("./features")(app);
//
// Order matters:
//   1. the verification router goes FIRST so it can answer /api/register and
//      guard /api/login before your groupmates' handlers run.
//   2. everything else is new URLs, so the order does not matter.
const authRoutes = require("./auth-verification/auth.routes");
const notificationRoutes = require("./notifications/notification.routes");
const priceDropRoutes = require("./book-price-drops/price-drop.routes");
const groupOrderRoutes = require("./group-orders/group-orders.routes");
const stallRoutes = require("./stall-preorder/stall.routes");
const pickupRoutes = require("./pickup-orders/pickup.routes");
const path = require("path");
const { startPriceDropTimer } = require("./book-price-drops/price-drop.service");

module.exports = function mountMyFeatures(app) {
  app.use("/api", authRoutes);
  app.use("/api", notificationRoutes);
  app.use("/api", priceDropRoutes);
  app.use("/api", groupOrderRoutes);
  app.use("/api", stallRoutes);
  app.use("/api", pickupRoutes);

  // Page addresses for my pages (same style as your groupmates' "/books" etc.).
  const pages = {
    "/my-features": "index.html",
    "/groups": "groups.html",
    "/seller/bulk-orders": "seller-bulk-orders.html",
    "/admin/bulk-rules": "admin-bulk-rules.html",
    "/stalls": "stalls.html",
    "/stall/manage": "stall-manage.html",
    "/seller/today": "seller-today.html",
    "/notifications": "notifications.html",
  };

  for (const [url, file] of Object.entries(pages)) {
    app.get(url, (req, res) => {
      res.sendFile(path.join(__dirname, "..", "public", "my-features", file));
    });
  }

  startPriceDropTimer();
};
