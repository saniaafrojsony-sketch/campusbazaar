const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "public")));

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/portal", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "portal.html"));
});

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "CampusBazaar" });
});

app.listen(PORT, () => {
  console.log(`CampusBazaar running at http://localhost:${PORT}`);
});
