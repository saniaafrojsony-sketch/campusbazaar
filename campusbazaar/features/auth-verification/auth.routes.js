const express = require("express");
const controller = require("./auth.controller");

const router = express.Router();

router.post("/register", controller.register);
router.post("/verify-email", controller.verifyEmail);
router.post("/resend-code", controller.resendCode);
router.post("/login", controller.loginGuard); // then falls through to the original login

module.exports = router;
