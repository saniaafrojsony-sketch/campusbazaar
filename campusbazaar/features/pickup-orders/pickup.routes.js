const express = require("express");
const controller = require("./pickup.controller");
const { requireSeller } = require("../shared/middleware");

const router = express.Router();

router.get("/seller/todays-orders", requireSeller, controller.listTodaysOrders);
router.patch("/seller/bulk-orders/:id/verify", requireSeller, controller.verifyBulkOrder);
router.patch("/seller/bulk-orders/:id/no-show", requireSeller, controller.markBulkNoShow);

module.exports = router;
