const AppError = require("./AppError");

// Tiny helpers to read and check numbers coming from req.body.

// Whole number that must be at least `min`. Throws a friendly error if not.
function readWholeNumber(value, label, min = 1) {
  const number = Number(value);

  if (!Number.isInteger(number) || number < min) {
    throw new AppError(400, `${label} must be a whole number of ${min} or more.`);
  }
  return number;
}

// Number (decimals allowed) that must be at least `min`.
function readMoney(value, label, min = 0) {
  const number = Number(value);

  if (!Number.isFinite(number) || number < min) {
    throw new AppError(400, `${label} must be a number of ${min} or more.`);
  }
  return Math.round(number * 100) / 100;
}

function roundMoney(value) {
  return Math.round(Number(value) * 100) / 100;
}

module.exports = { readWholeNumber, readMoney, roundMoney };
