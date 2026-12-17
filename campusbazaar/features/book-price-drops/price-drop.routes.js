const express = require("express");
const controller = require("./price-drop.controller");
const { requireAdmin } = require("../shared/middleware");

const router = express.Router();

router.post("/admin/run-price-drops", requireAdmin, controller.runNow);

module.exports = router;
