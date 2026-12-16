// Creates the admin account and the default platform settings.
// Safe to run more than once: nothing is duplicated.
require("dotenv").config();

const bcrypt = require("bcryptjs");
const prisma = require("../db");

async function main() {
  await prisma.platformSetting.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });

  const email = "admin@campusbazaar.test";
  const passwordHash = await bcrypt.hash("admin123", 10);

  await prisma.user.upsert({
    where: { email },
    update: { role: "ADMIN", passwordHash },
    create: {
      name: "CampusBazaar Admin",
      email,
      passwordHash,
      role: "ADMIN",
    },
  });

  console.log("Admin ready: admin@campusbazaar.test / admin123");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
