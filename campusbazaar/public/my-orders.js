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

function starsText(stars) {
  const count = Math.max(0, Math.min(5, Number(stars) || 0));
  return "★".repeat(count) + "☆".repeat(5 - count);
}

function sellerTrustText(seller) {
  if (!seller) return "";
  const rating =
    seller.ratingCount > 0
      ? "★ " + Number(seller.averageRating).toFixed(1) + " (" + seller.ratingCount + ")"
      : "No ratings yet";
  const trust =
    seller.trustScore == null
      ? ""
      : " - Trust " + Number(seller.trustScore).toFixed(0) + "/100";
  return ' <span class="trust-line">' + rating + trust + "</span>";
}

function ratingBoxHtml(order) {
  if (order.status !== "COMPLETED") return "";

  if (order.rating) {
    return (
      '<div class="rating-box">' +
      "<strong>Your rating: " +
      starsText(order.rating.stars) +
      " (" +
      order.rating.stars +
      "/5)</strong>" +
      (order.rating.comment
        ? "<p>" + escapeHtml(order.rating.comment) + "</p>"
        : '<p class="muted">No comment.</p>') +
      "</div>"
    );
  }

  return (
    '<form class="rating-form" data-rating-form data-id="' +
    order.id +
    '">' +
    '<label>Rate the seller' +
    '<select name="stars" required>' +
    '<option value="5">5 stars - Excellent</option>' +
    '<option value="4">4 stars - Good</option>' +
    '<option value="3">3 stars - Okay</option>' +
    '<option value="2">2 stars - Poor</option>' +
    '<option value="1">1 star - Bad</option>' +
    "</select></label>" +
    '<label>Comment (optional)' +
    '<input name="comment" type="text" maxlength="500" placeholder="How was the food and pickup?" />' +
    "</label>" +
    '<button type="submit" class="small">Submit rating</button>' +
    "</form>"
  );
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
    (order.seller
      ? '<a href="/sellers/' +
        order.seller.id +
        '">' +
        escapeHtml(order.seller.name) +
        "</a>" +
        sellerTrustText(order.seller)
      : "Unknown") +
    "</p>" +
    '<p class="muted">Ordered ' +
    formatTime(order.placedAt) +
    "</p>" +
    (order.completedAt
      ? '<p class="muted">Completed ' +
        formatTime(order.completedAt) +
        "</p>"
      : "") +
    ratingBoxHtml(order) +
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

list.addEventListener("submit", async (event) => {
  const form = event.target.closest("form[data-rating-form]");
  if (!form) return;
  event.preventDefault();

  const data = new FormData(form);
  const stars = Number(data.get("stars"));
  const comment = String(data.get("comment") || "").trim();
  const button = form.querySelector("button");

  hideMessage();
  button.disabled = true;

  try {
    const result = await api("/api/orders/" + form.dataset.id + "/rating", {
      method: "POST",
      body: JSON.stringify({ stars, comment }),
    });
    showMessage(
      "Rating saved. Seller trust score is now " +
        result.sellerTrust.trustScore +
        "/100.",
      "success",
    );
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
