// REPOSITORY: the only file in this feature that talks to the database.
const prisma = require("../../db");

function findUserByEmail(email) {
  return prisma.user.findUnique({ where: { email } });
}

function findProfile(userId) {
  return prisma.userProfile.findUnique({ where: { userId } });
}

// Creates the user (your groupmates' table) and our profile row together.
// The profile has emailVerifiedAt = null, which means "not verified yet".
function createUserWithProfile({ name, email, passwordHash, role }) {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { name, email, passwordHash, role },
    });
    await tx.userProfile.create({ data: { userId: user.id } });
    return user;
  });
}

function createToken({ userId, codeHash, expiresAt }) {
  return prisma.emailVerificationToken.create({
    data: { userId, codeHash, expiresAt },
  });
}

// Newest code that has not been used yet.
function findLatestOpenToken(userId) {
  return prisma.emailVerificationToken.findFirst({
    where: { userId, usedAt: null },
    orderBy: { createdAt: "desc" },
  });
}

function findLatestToken(userId) {
  return prisma.emailVerificationToken.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
}

function countTokensSince(userId, since) {
  return prisma.emailVerificationToken.count({
    where: { userId, createdAt: { gte: since } },
  });
}

function addWrongAttempt(tokenId) {
  return prisma.emailVerificationToken.update({
    where: { id: tokenId },
    data: { attempts: { increment: 1 } },
  });
}

// Marks the code as used and the email as verified, in one transaction.
function markVerified(tokenId, userId) {
  return prisma.$transaction([
    prisma.emailVerificationToken.update({
      where: { id: tokenId },
      data: { usedAt: new Date() },
    }),
    prisma.userProfile.update({
      where: { userId },
      data: { emailVerifiedAt: new Date() },
    }),
  ]);
}

module.exports = {
  findUserByEmail,
  findProfile,
  createUserWithProfile,
  createToken,
  findLatestOpenToken,
  findLatestToken,
  countTokensSince,
  addWrongAttempt,
  markVerified,
};
