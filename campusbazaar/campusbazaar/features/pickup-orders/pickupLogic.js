// Feature 4 - small pure helpers (no database).

// Bangladesh is UTC+6 = 360 minutes. The server may run in another time zone
// (for example UTC on a cloud host), so "today" is worked out for this offset
// unless the browser sends its own (see tzOffsetMinutes in routes.js).
const DEFAULT_TZ_OFFSET_MINUTES = 360;

function pad(number) {
  return String(number).padStart(2, "0");
}

// Returns the start and end of one calendar day as real Date objects.
//   dateText      "2026-12-16" or empty (empty = today)
//   offsetMinutes minutes ahead of UTC, e.g. 360 for Dhaka
// Returns null when dateText is not a real date.
function dayRange(dateText, offsetMinutes, now = new Date()) {
  let year;
  let month;
  let day;

  if (dateText) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateText));
    if (!match) return null;
    year = Number(match[1]);
    month = Number(match[2]);
    day = Number(match[3]);

    // Reject things like 2026-02-31.
    const check = new Date(Date.UTC(year, month - 1, day));
    if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
      return null;
    }
  } else {
    // "Today" as the wall clock at that offset reads it.
    const local = new Date(now.getTime() + offsetMinutes * 60 * 1000);
    year = local.getUTCFullYear();
    month = local.getUTCMonth() + 1;
    day = local.getUTCDate();
  }

  const start = new Date(Date.UTC(year, month - 1, day) - offsetMinutes * 60 * 1000);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);

  return { start, end, label: `${year}-${pad(month)}-${pad(day)}` };
}

// The "consume within" notice shown next to food.
function consumeNotice(hours) {
  if (!hours) {
    return "No consume-within time was given. Eat it as soon as you can after pickup.";
  }
  return `Consume within ${hours} hour${hours === 1 ? "" : "s"} of pickup to stay safe.`;
}

// The latest safe time to eat, counted from when the food was collected.
// Returns null if the food is not collected yet or the seller gave no hours.
function consumeByTime(hours, collectedAt) {
  if (!hours || !collectedAt) return null;
  return new Date(new Date(collectedAt).getTime() + hours * 60 * 60 * 1000);
}

module.exports = {
  DEFAULT_TZ_OFFSET_MINUTES,
  dayRange,
  consumeNotice,
  consumeByTime,
};
