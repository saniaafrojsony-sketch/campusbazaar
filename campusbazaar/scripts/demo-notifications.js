// Creates sample notifications for every existing account to verify the bell,
// the /notifications page, and deduplication (safe to run more than once).
require("dotenv").config();

const prisma = require("../db");
const { notify } = require("../lib/notify");

async function main() {
  const users = await prisma.user.findMany({
    select: { id: true, name: true, email: true, role: true },
  });

  if (users.length === 0) {
    console.log("No users found. Run `npm run db:seed` or register an account first.");
    return;
  }

  for (const user of users) {
    await notify({
      userId: user.id,
      category: "WELCOME",
      title: "Welcome to CampusBazaar alerts",
      message: `Hi ${user.name}, in-app notifications for orders, wishlists and payments appear here.`,
      dedupeKey: `demo-welcome:${user.id}`,
      emailQueued: false,
    });

    if (user.role === "ADMIN") {
      await notify({
        userId: user.id,
        category: "PAYMENT_AUTHORIZER",
        title: "Authorizer queue ready",
        message: "New bKash and cash task payments awaiting verification will alert you here.",
        dedupeKey: `demo-admin-queue:${user.id}`,
        emailQueued: true,
      });
    } else {
      await notify({
        userId: user.id,
        category: "WISHLIST_MATCH",
        title: "Sample wishlist alert",
        message: "When a seller lists a book matching your wishlist, you will get one alert per match.",
        dedupeKey: `demo-wishlist:${user.id}`,
        emailQueued: true,
      });
    }
  }

  console.log(`Seeded demo notifications for ${users.length} account(s).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
