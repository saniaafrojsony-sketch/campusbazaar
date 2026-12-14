const message = document.getElementById("message");
const body = document.getElementById("orders-body");
const notLoggedIn = document.getElementById("not-logged-in");
const list = document.getElementById("orders-list");
const empty = document.getElementById("empty");

// ---------- Helpers ----------

function showMessage(text, type = "error") {
  message.textContent = text;
  message.className = "message" + (type === "success" ? " success" : "");
}

function hideMessage() {
  message.className = "message hidden";
}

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

function statusLabel(status) {
  if (status === "COMPLETED") return "Completed";
  if (status === "NO_SHOW") return "Missed pickup";
  if (status === "CANCELLED") return "Cancelled";
  return "Waiting for pickup";
}

function statusClass(status) {
  if (status === "COMPLETED") return "badge-open";
  if (status === "NO_SHOW") return "badge-sold-out";
  if (status === "CANCELLED") return "badge-closed";
  return "badge-open";
}

// ---------- Cards ----------

function cardHtml(order) {
  const waiting = order.status === "PLACED";
  const pickupStarted = new Date(order.pickupStart) <= new Date();

  const code = waiting
    ? '<p class="muted">Handover code</p><span class="handover-code">' +
      escapeHtml(order.handoverCode) +
      "</span>"
    : "";

  const cancelButton =
    waiting && !pickupStarted
      ? '<div class="card-actions">' +
        '<button type="button" class="secondary small" data-action="cancel" data-id="' +
        order.id +
        '">Cancel order</button>' +
        "</div>"
      : "";

  const pickupPoint = order.foodListing
    ? order.foodListing.pickupPoint
    : "Campus";

  return (
    '<article class="food-card">' +
    '<div class="food-body">' +
    '<div class="food-head">' +
    "<h3>" +
    escapeHtml(order.itemName) +
    "</h3>" +
    '<span class="badge ' +
    statusClass(order.status) +
    '">' +
    statusLabel(order.status) +
    "</span>" +
    "</div>" +
    code +
    '<p class="food-price">' +
    formatPrice(order.totalAmount) +
    " BDT</p>" +
    '<p class="muted">' +
    order.quantity +
    " × " +
    formatPrice(order.unitPrice) +
    " BDT</p>" +
    '<p class="muted">Pickup: ' +
    escapeHtml(pickupPoint) +
    "</p>" +
    '<p class="muted">' +
    formatTime(order.pickupStart) +
    " – " +
    formatTime(order.pickupEnd) +
    "</p>" +
    '<p class="muted">Seller: ' +
    escapeHtml(order.seller ? order.seller.name : "Unknown") +
    "</p>" +
    '<p class="muted">Ordered ' +
    formatTime(order.placedAt) +
    "</p>" +
    (order.completedAt
      ? '<p class="muted">Completed ' +
        formatTime(order.completedAt) +
        "</p>"
      : "") +
    cancelButton +
    "</div>" +
    "</article>"
  );
}

// ---------- Load ----------

async function loadOrders() {
  const data = await api("/api/my-orders");
  list.innerHTML = data.orders.map(cardHtml).join("");
  empty.classList.toggle("hidden", data.orders.length > 0);
}

list.addEventListener("click", async (event) => {
  const button = event.target.closest('button[data-action="cancel"]');
  if (!button) return;

  if (!confirm("Cancel this order? The portions go back on sale.")) return;

  hideMessage();
  button.disabled = true;

  try {
    await api("/api/orders/" + button.dataset.id + "/cancel", {
      method: "PATCH",
    });
    showMessage("Order cancelled.", "success");
    await loadOrders();
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
  } finally {
    button.disabled = false;
  }
});

// ---------- Log out ----------

document.getElementById("logout-btn").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST" });
  } catch (error) {
    // Even if the request fails, send the user to the login page.
  }
  location.href = "/login";
});

// ---------- Start ----------

(async () => {
  try {
    const data = await api("/api/me");

    if (!data.user) {
      notLoggedIn.classList.remove("hidden");
      return;
    }

    document.getElementById("who").textContent = data.user.name;
    body.classList.remove("hidden");
    await loadOrders();
  } catch (error) {
    showMessage(error.message);
  }
})();
