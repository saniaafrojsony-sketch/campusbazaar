// CONTROLLER: reads req.body, calls the service, sends the answer.
const bcrypt = require("bcryptjs");
const service = require("./auth.service");
const repo = require("./auth.repository");
const { sendError } = require("../shared/respond");

const VERIFY_PAGE = "/verify-email.html";

// POST /api/register
// NOTE: your groupmates' login.html expects a logged-in "user" back from
// /api/register. We must NOT log the person in before verifying, so we answer
// with status 403 and a clear message. Their page shows that message to the
// user, and verify-email.html (ours) finishes the sign-up.
async function register(req, res) {
  try {
    const result = await service.register(req.body);

    res.status(403).json({
      error:
        "Account created! We emailed a 5-digit code to " +
        result.email +
        ". Open " +
        VERIFY_PAGE +
        "?email=" +
        encodeURIComponent(result.email) +
        " to enter it, then log in.",
      needsVerification: true,
      verifyPage: VERIFY_PAGE,
      email: result.email,
    });
  } catch (error) {
    sendError(res, error, "Could not create the account.");
  }
}

// POST /api/verify-email   body: { email, code }
async function verifyEmail(req, res) {
  try {
    await service.verifyEmail(req.body);
    res.json({ message: "Email verified. You can log in now." });
  } catch (error) {
    sendError(res, error, "Could not verify the code.");
  }
}

// POST /api/resend-code   body: { email }
async function resendCode(req, res) {
  try {
    await service.resendCode(req.body);
    res.json({ message: "If that account needs a code, a new one was sent." });
  } catch (error) {
    sendError(res, error, "Could not send a new code.");
  }
}

// POST /api/login  (guard only)
// Checks the password first, so a stranger cannot learn who is unverified.
// If the email is not verified: stop with 403. Otherwise call next() and let
// your groupmates' login handler do its normal work.
async function loginGuard(req, res, next) {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (await service.isBlockedFromLogin(email)) {
      const user = await repo.findUserByEmail(email);
      const passwordMatches = await bcrypt.compare(password, user.passwordHash);

      if (passwordMatches) {
        return res.status(403).json({
          error:
            "Please verify your email first. Open " +
            VERIFY_PAGE +
            "?email=" +
            encodeURIComponent(email) +
            " and enter the 5-digit code.",
          needsVerification: true,
        });
      }
    }

    next();
  } catch (error) {
    sendError(res, error, "Could not log in.");
  }
}

module.exports = { register, verifyEmail, resendCode, loginGuard };
