// Login checks for my routes. They read the same session your groupmates'
// login creates (req.session.user), so nothing has to change in their code.

function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  next();
}

function requireSeller(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  if (req.session.user.role !== "SELLER") {
    return res.status(403).json({ error: "Only sellers can do this." });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  if (req.session.user.role !== "ADMIN") {
    return res.status(403).json({ error: "Only the admin can do this." });
  }
  next();
}

module.exports = { requireLogin, requireSeller, requireAdmin };
