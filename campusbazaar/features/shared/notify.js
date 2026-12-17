const prisma = require("../../db");
const { sendEmail } = require("./email");

// Tells one user about something. It does three things:
//   1. saves an in-app Notification (shown by GET /api/notifications)
//   2. sends an email
//   3. saves a copy in your groupmates' NotificationLog table
//
// It never throws: if the email fails, the main action (placing an order,
// dropping a price...) must still succeed. The failure is only logged.
async function notifyUser(userId, title, message) {
  try {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return;
    }

    await prisma.notification.create({
      data: { userId, title, message },
    });

    const subject = "CampusBazaar: " + title;
    const text = `Hello ${user.name},\n\n${message}\n\n- CampusBazaar`;

    await prisma.notificationLog.create({
      data: { userId, emailTo: user.email, subject, body: text },
    });

    await sendEmail({ to: user.email, subject, text });
  } catch (error) {
    console.error("Could not notify user " + userId + ":", error.message);
  }
}

module.exports = { notifyUser };
