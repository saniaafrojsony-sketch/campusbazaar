// Sends one email. No extra npm package is needed.
//
// EMAIL_PROVIDER in .env decides how:
//   console (default) -> prints the email in the terminal. Good for testing.
//   gmail             -> sends through the Gmail API using the 4 GMAIL_* values.

function getProvider() {
  return String(process.env.EMAIL_PROVIDER || "console").toLowerCase();
}

// ---------- Provider 1: print to the terminal ----------
async function sendWithConsole({ to, subject, text }) {
  console.log("\n----- EMAIL (console mode) -----");
  console.log("To:      " + to);
  console.log("Subject: " + subject);
  console.log(text);
  console.log("--------------------------------\n");
}

// ---------- Provider 2: Gmail API ----------

// Trade the long-lived refresh token for a short-lived access token.
async function getGmailAccessToken() {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GMAIL_CLIENT_ID || "",
      client_secret: process.env.GMAIL_CLIENT_SECRET || "",
      refresh_token: process.env.GMAIL_REFRESH_TOKEN || "",
      grant_type: "refresh_token",
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error("Gmail token error: " + JSON.stringify(data));
  }
  return data.access_token;
}

// Gmail wants the whole email as one base64url text.
function buildRawMessage({ to, subject, text }) {
  const from = process.env.EMAIL_FROM || "CampusBazaar";
  const encodedSubject = "=?UTF-8?B?" + Buffer.from(subject).toString("base64") + "?=";

  const lines = [
    "From: " + from,
    "To: " + to,
    "Subject: " + encodedSubject,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "",
    text,
  ];

  return Buffer.from(lines.join("\r\n")).toString("base64url");
}

async function sendWithGmail({ to, subject, text }) {
  const accessToken = await getGmailAccessToken();

  const response = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + accessToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw: buildRawMessage({ to, subject, text }) }),
    }
  );

  if (!response.ok) {
    throw new Error("Gmail send error: " + (await response.text()));
  }
}

// ---------- The one function the rest of the code calls ----------
async function sendEmail({ to, subject, text }) {
  if (getProvider() === "gmail") {
    return sendWithGmail({ to, subject, text });
  }
  return sendWithConsole({ to, subject, text });
}

module.exports = { sendEmail };
