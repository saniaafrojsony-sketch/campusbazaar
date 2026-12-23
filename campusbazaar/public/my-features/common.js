// Helpers shared by all my feature pages.
// They use the same login session as your groupmates' pages.

const message = document.getElementById("message");

function showMessage(text, type = "error") {
  message.textContent = text;
  message.className = "message" + (type === "success" ? " success" : "");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function hideMessage() {
  message.className = "message hidden";
}

// Sends JSON and throws a readable error when the server says no.
async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.error || "Something went wrong.");
    error.status = response.status;
    throw error;
  }
  return data;
}

// Send a body with PATCH / POST / PUT.
function send(method, url, body) {
  return api(url, { method, body: JSON.stringify(body || {}) });
}

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatPrice(value) {
  return Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function formatTime(value) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

// Turns a status like NO_SHOW into a label + a badge colour.
const STATUS_TEXT = {
  PENDING: "Waiting for seller",
  ACCEPTED: "Accepted",
  DECLINED: "Declined",
  CANCELLED: "Cancelled",
  COMPLETED: "Completed",
  NO_SHOW: "No-show",
  RESERVED: "Reserved",
  COLLECTED: "Collected",
  PLACED: "Waiting for pickup",
};

function statusBadge(status) {
  let css = "badge-open";
  if (status === "PENDING") css = "badge-pending";
  if (status === "DECLINED" || status === "NO_SHOW") css = "badge-sold-out";
  if (status === "CANCELLED") css = "badge-closed";
  return (
    '<span class="badge ' + css + '">' + (STATUS_TEXT[status] || status) + "</span>"
  );
}

// Starts a page:
//   allowedRoles - e.g. ["SELLER"], or null when any logged-in user may enter
//   onReady(user) - called when the person may use the page
async function startPage(allowedRoles, onReady) {
  document.getElementById("logout-btn").addEventListener("click", async () => {
    try {
      await api("/api/logout", { method: "POST" });
    } catch (error) {
      // Even if the request fails, go to the login page.
    }
    location.href = "/login";
  });

  try {
    const data = await api("/api/me");

    if (!data.user) {
      document.getElementById("not-logged-in").classList.remove("hidden");
      return;
    }

    document.getElementById("who").textContent =
      data.user.name + " (" + data.user.role.toLowerCase() + ")";

    if (allowedRoles && !allowedRoles.includes(data.user.role)) {
      document.getElementById("wrong-role").classList.remove("hidden");
      return;
    }

    document.getElementById("page-body").classList.remove("hidden");
    loadUnreadCount();
    await onReady(data.user);
  } catch (error) {
    showMessage(error.message);
  }
}

// Little red number next to "Notifications" in the top bar.
async function loadUnreadCount() {
  try {
    const data = await api("/api/notifications/unread-count");
    const dot = document.getElementById("unread");
    dot.textContent = data.count;
    dot.classList.toggle("hidden", data.count === 0);
  } catch (error) {
    // Not important if it fails.
  }
}

// Runs an action from a button: shows errors, reloads the page data after.
async function runAction(button, action, successText, reload) {
  hideMessage();
  if (button) button.disabled = true;

  try {
    await action();
    if (successText) showMessage(successText, "success");
    await reload();
    loadUnreadCount();
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
  } finally {
    if (button) button.disabled = false;
  }
}
