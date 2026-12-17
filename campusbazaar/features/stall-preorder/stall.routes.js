const express = require("express");
const controller = require("./stall.controller");
const { requireLogin } = require("../shared/middleware");

const router = express.Router();

// ----- Everyone logged in -----
router.get("/stalls", requireLogin, controller.listStalls);
router.get("/stalls/:stallId/menu", requireLogin, controller.getMenu);

// ----- Students: pre-order -----
router.post("/stalls/:stallId/pre-orders", requireLogin, controller.placePreOrder);
router.get("/my-pre-orders", requireLogin, controller.listMyPreOrders);
router.patch("/pre-orders/:id/cancel", requireLogin, controller.cancelPreOrder);

// ----- Club rep (the service checks that it is YOUR stall) -----
router.get("/my-stalls", requireLogin, controller.listMyStalls);
router.get("/stalls/:stallId/menu/manage", requireLogin, controller.listFullMenu);
router.post("/stalls/:stallId/menu", requireLogin, controller.addMenuItem);
router.patch("/stalls/:stallId/menu/:itemId", requireLogin, controller.updateMenuItem);
router.delete("/stalls/:stallId/menu/:itemId", requireLogin, controller.hideMenuItem);
router.put("/stalls/:stallId/preorder-settings", requireLogin, controller.savePreorderSetting);
router.get("/stalls/:stallId/pre-orders", requireLogin, controller.listStallPreOrders);
router.post("/stalls/:stallId/pre-orders/verify", requireLogin, controller.verifyPickupCode);

module.exports = router;
