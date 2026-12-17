const AppError = require("./AppError");

// Used inside every controller's catch block.
//  - AppError  -> a planned error, send its message and status.
//  - anything else -> a real bug, log it and send a safe message.
function sendError(res, error, fallbackMessage) {
  if (error instanceof AppError) {
    return res.status(error.status).json({ error: error.message });
  }

  console.error(error);
  return res.status(500).json({ error: fallbackMessage || "Something went wrong." });
}

module.exports = { sendError };
