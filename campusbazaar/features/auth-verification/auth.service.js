// SERVICE: the rules of registration and email verification.
const bcrypt = require("bcryptjs");
const AppError = require("../shared/AppError");
const { makeFiveDigitCode } = require("../shared/codes");
const { sendEmail } = require("../shared/email");
const repo = require("./auth.repository");

const CODE_LIFETIME_MINUTES = 15;
const MAX_WRONG_ATTEMPTS = 5;
const RESEND_WAIT_SECONDS = 60;
const MAX_CODES_PER_HOUR = 5;

function cleanEmail(value) {
  return String(value || "").trim().toLowerCase();
}

// Optional rule from .env, for example ALLOWED_EMAIL_DOMAIN=bracu.ac.bd
// Leave it empty to allow any email.
function checkEmailDomain(email) {
  const allowed = String(process.env.ALLOWED_EMAIL_DOMAIN || "").trim().toLowerCase();
  if (allowed && !email.endsWith("@" + allowed)) {
    throw new AppError(400, "Please use your university email (@" + allowed + ").");
  }
}

// Makes a new 5-digit code, saves its hash and emails the code.
async function createAndSendCode(user) {
  const code = makeFiveDigitCode();
  const codeHash = await bcrypt.hash(code, 10);
  const expiresAt = new Date(Date.now() + CODE_LIFETIME_MINUTES * 60 * 1000);

  await repo.createToken({ userId: user.id, codeHash, expiresAt });

  await sendEmail({
    to: user.email,
    subject: "CampusBazaar: your verification code",
    text:
      `Hello ${user.name},\n\n` +
      `Your CampusBazaar verification code is: ${code}\n\n` +
      `It works for ${CODE_LIFETIME_MINUTES} minutes. If you did not sign up, ignore this email.`,
  });
}

// ---------- Register ----------
async function register(input) {
  // Step 1: read and check the fields (same rules as the original register).
  const name = String(input.name || "").trim();
  const email = cleanEmail(input.email);
  const password = String(input.password || "");
  const role = input.role === "SELLER" ? "SELLER" : "STUDENT";

  if (!name || !email || !password) {
    throw new AppError(400, "Name, email and password are required.");
  }
  if (!email.includes("@")) {
    throw new AppError(400, "Please enter a valid email.");
  }
  if (password.length < 6) {
    throw new AppError(400, "Password must be at least 6 characters.");
  }
  checkEmailDomain(email);

  // Step 2: the email must be new.
  const existing = await repo.findUserByEmail(email);
  if (existing) {
    throw new AppError(409, "That email is already registered.");
  }

  // Step 3: save the user, then email the 5-digit code.
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await repo.createUserWithProfile({ name, email, passwordHash, role });
  await createAndSendCode(user);

  return { email: user.email };
}

// ---------- Verify the code ----------
async function verifyEmail(input) {
  const email = cleanEmail(input.email);
  const code = String(input.code || "").trim();

  if (!/^\d{5}$/.test(code)) {
    throw new AppError(400, "Enter the 5-digit code from your email.");
  }

  const user = await repo.findUserByEmail(email);
  const profile = user ? await repo.findProfile(user.id) : null;
  if (!user || !profile) {
    throw new AppError(400, "That code is not correct.");
  }
  if (profile.emailVerifiedAt) {
    throw new AppError(400, "This email is already verified. You can log in.");
  }

  const token = await repo.findLatestOpenToken(user.id);
  if (!token) {
    throw new AppError(400, "No active code. Please ask for a new one.");
  }
  if (token.expiresAt < new Date()) {
    throw new AppError(400, "This code has expired. Please ask for a new one.");
  }
  if (token.attempts >= MAX_WRONG_ATTEMPTS) {
    throw new AppError(429, "Too many wrong tries. Please ask for a new code.");
  }

  const matches = await bcrypt.compare(code, token.codeHash);
  if (!matches) {
    await repo.addWrongAttempt(token.id);
    throw new AppError(400, "That code is not correct.");
  }

  await repo.markVerified(token.id, user.id);
}

// ---------- Send a new code ----------
async function resendCode(input) {
  const email = cleanEmail(input.email);
  const user = await repo.findUserByEmail(email);
  const profile = user ? await repo.findProfile(user.id) : null;

  // Same answer whether or not the email exists, so nobody can probe accounts.
  if (!user || !profile || profile.emailVerifiedAt) {
    return;
  }

  const latest = await repo.findLatestToken(user.id);
  if (latest) {
    const secondsSince = (Date.now() - latest.createdAt.getTime()) / 1000;
    if (secondsSince < RESEND_WAIT_SECONDS) {
      throw new AppError(
        429,
        `Please wait ${Math.ceil(RESEND_WAIT_SECONDS - secondsSince)} seconds before asking again.`
      );
    }
  }

  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  if ((await repo.countTokensSince(user.id, oneHourAgo)) >= MAX_CODES_PER_HOUR) {
    throw new AppError(429, "Too many codes requested. Try again in an hour.");
  }

  await createAndSendCode(user);
}

// ---------- Login guard ----------
// Runs BEFORE your groupmates' login. It only blocks a user whose email is
// not verified yet. Everyone else passes on to their login untouched.
async function isBlockedFromLogin(emailInput) {
  const user = await repo.findUserByEmail(cleanEmail(emailInput));
  if (!user) {
    return false;
  }
  const profile = await repo.findProfile(user.id);
  // No profile row = older account or admin = treated as verified.
  return Boolean(profile && !profile.emailVerifiedAt);
}

module.exports = { register, verifyEmail, resendCode, isBlockedFromLogin };
