// The ONE entry point for my four features.
// server.js calls this with a single line:   require("./features")(app);
//
// Feature 1  Course-linked items & books   -> /api/course-items
// Feature 2  Group and bulk orders         -> /api/group-orders
// Feature 3  Stall menu and pre-order      -> /api/stall-preorders
// Feature 4  Pickup verification & orders  -> /api/pickup

const { startPriceDropScheduler } = require("./course-items/priceDropJob");

module.exports = function mountMyFeatures(app) {
  app.use("/api/course-items", require("./course-items/routes"));
  app.use("/api/group-orders", require("./group-orders/routes"));
  app.use("/api/stall-preorders", require("./stall-preorders/routes"));
  app.use("/api/pickup", require("./pickup-orders/routes"));

  // Weekly price drops now also run in the background (Feature 1).
  startPriceDropScheduler();
};
