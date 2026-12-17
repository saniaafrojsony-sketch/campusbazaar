// A small error class. Services throw it when something is wrong with the
// request (wrong code, not allowed, not found...). Controllers catch it and
// send the message and status back to the browser.
//
// Example:  throw new AppError(404, "Order not found.");
class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

module.exports = AppError;
