const service = require("./price-drop.service");
const { sendError } = require("../shared/respond");

// POST /api/admin/run-price-drops
// The admin can run the job right now instead of waiting for the hourly timer.
async function runNow(req, res) {
  try {
    const result = await service.runPriceDropJob();
    res.json(result);
  } catch (error) {
    sendError(res, error, "Could not run the price drop job.");
  }
}

module.exports = { runNow };
