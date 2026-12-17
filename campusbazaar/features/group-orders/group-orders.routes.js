const express = require("express");
const groups = require("./group.controller");
const bulk = require("./bulk-order.controller");
const { requireLogin, requireSeller, requireAdmin } = require("../shared/middleware");

const router = express.Router();

// ----- Admin rules -----
router.get("/bulk-rules", requireLogin, bulk.getRules);
router.put("/admin/bulk-rules", requireAdmin, bulk.saveRules);

// ----- Groups -----
router.post("/groups", requireLogin, groups.createGroup);
router.get("/groups", requireLogin, groups.listMyGroups);
router.get("/groups/:id", requireLogin, groups.getGroup);
router.post("/groups/:id/members", requireLogin, groups.addMember);
router.delete("/groups/:id/members/:userId", requireLogin, groups.removeMember);

// ----- Bulk orders (group side) -----
router.post("/groups/:id/bulk-orders", requireLogin, bulk.placeOrder);
router.get("/groups/:id/bulk-orders", requireLogin, bulk.listGroupOrders);
router.get("/my-bulk-orders", requireLogin, bulk.listMyOrders);
router.patch("/bulk-orders/:id/cancel", requireLogin, bulk.cancelOrder);

// ----- Bulk orders (seller side) -----
router.get("/seller/bulk-orders", requireSeller, bulk.listSellerOrders);
router.patch("/seller/bulk-orders/:id/accept", requireSeller, bulk.acceptOrder);
router.patch("/seller/bulk-orders/:id/decline", requireSeller, bulk.declineOrder);

module.exports = router;
