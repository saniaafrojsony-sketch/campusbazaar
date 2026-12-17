const crypto = require("crypto");

// A random 6-digit code like "048213". Leading zeros are kept (it is text).
function makeSixDigitCode() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, "0");
}

// A random 5-digit code for email verification, like "04821".
function makeFiveDigitCode() {
  return String(crypto.randomInt(0, 100000)).padStart(5, "0");
}

// Keeps making 6-digit codes until `isFree(code)` says nobody has it yet.
// `isFree` is an async function given by the caller (it checks the database).
async function makeUniqueSixDigitCode(isFree) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = makeSixDigitCode();
    if (await isFree(code)) {
      return code;
    }
  }
  throw new Error("Could not make a unique code.");
}

module.exports = { makeSixDigitCode, makeFiveDigitCode, makeUniqueSixDigitCode };
