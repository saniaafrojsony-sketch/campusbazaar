const message = document.getElementById("message");
const profilePanel = document.getElementById("profile-panel");
const reviewsPanel = document.getElementById("reviews-panel");
const foodsPanel = document.getElementById("foods-panel");
const booksPanel = document.getElementById("books-panel");

// ---------- Helpers ----------

function showMessage(text, type = "error") {
  message.textContent = text;
  message.className = "message" + (type === "success" ? " success" : "");
}

function hideMessage() {
  message.className = "message hidden";
}

async function api(url) {
  const response = await fetch(url);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Something went wrong.");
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

function formatDate(value) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatFairDate(value) {
  return new Date(value).toLocaleDateString(undefined, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
}

function starsText(stars) {
  const count = Math.max(0, Math.min(5, Number(stars) || 0));
  return "★".repeat(count) + "☆".repeat(5 - count);
}

function ratingText(seller) {
  return seller.ratingCount > 0
    ? Number(seller.averageRating).toFixed(1) + " / 5"
    : "No ratings yet";
}

// ---------- Rendering ----------

function renderProfile(data) {
  const seller = data.seller;

  document.title = "CampusBazaar - " + seller.name;
  document.getElementById("seller-name").textContent = seller.name;
  document.getElementById("seller-status").innerHTML = seller.isSuspended
    ? '<span class="badge badge-sold-out">Suspended - under admin review</span>'
    : '<span class="badge badge-open">Active seller</span>';

  document.getElementById("trust-summary").innerHTML = [
    '<div class="stat-card"><strong>' +
      (seller.ratingCount > 0
        ? Number(seller.averageRating).toFixed(1) + " / 5"
        : "-") +
      "</strong><span>Average rating (" +
      seller.ratingCount +
      " review" +
      (seller.ratingCount === 1 ? "" : "s") +
      ")</span></div>",
    '<div class="stat-card"><strong>' +
      Number(seller.trustScore).toFixed(1) +
      " / 100</strong><span>Trust score</span></div>",
    '<div class="stat-card"><strong>' +
      seller.completedOrders +
      "</strong><span>Completed orders</span></div>",
    '<div class="stat-card"><strong>' +
      seller.upheldReports +
      "</strong><span>Upheld reports</span></div>",
    '<div class="stat-card"><strong>' +
      seller.missedPickups +
      "</strong><span>Missed pickups</span></div>",
  ].join("");

  const reviewsList = document.getElementById("reviews-list");
  const noReviews = document.getElementById("no-reviews");
  noReviews.classList.toggle("hidden", data.ratings.length > 0);
  reviewsList.innerHTML = data.ratings
    .map(
      (rating) =>
        '<article class="food-card"><div class="food-body">' +
        '<div class="food-head"><h3 class="stars">' +
        starsText(rating.stars) +
        "</h3>" +
        '<span class="muted">' +
        formatDate(rating.createdAt) +
        "</span></div>" +
        '<p class="muted">' +
        escapeHtml(rating.rater ? rating.rater.name : "Student") +
        "</p>" +
        "<p>" +
        (rating.comment
          ? escapeHtml(rating.comment)
          : '<span class="muted">No comment.</span>') +
        "</p></div></article>",
    )
    .join("");

  const foodsList = document.getElementById("foods-list");
  const noFoods = document.getElementById("no-foods");
  noFoods.classList.toggle("hidden", data.foods.length > 0);
  foodsList.innerHTML = data.foods
    .map(
      (food) =>
        '<article class="food-card"><div class="food-body">' +
        '<div class="food-head"><h3>' +
        escapeHtml(food.name) +
        "</h3>" +
        '<span class="badge badge-open">' +
        food.quantityLeft +
        " left</span></div>" +
        '<p class="food-price">' +
        formatPrice(food.price) +
        " BDT</p>" +
        '<p class="muted">Pickup: ' +
        escapeHtml(food.pickupPoint || "Campus") +
        " - " +
        formatDate(food.pickupStart) +
        " to " +
        formatDate(food.pickupEnd) +
        "</p>" +
        '<p><a href="/food">Order on the food page</a></p>' +
        "</div></article>",
    )
    .join("");

  const booksList = document.getElementById("books-list");
  const noBooks = document.getElementById("no-books");
  noBooks.classList.toggle("hidden", data.books.length > 0);
  booksList.innerHTML = data.books
    .map(
      (book) =>
        '<article class="food-card"><div class="food-body">' +
        "<h3>" +
        escapeHtml(book.title) +
        "</h3>" +
        (book.courseCode
          ? '<p class="tags"><span class="tag">' +
            escapeHtml(book.courseCode) +
            "</span></p>"
          : "") +
        '<p class="food-price">' +
        formatPrice(book.currentPrice) +
        " BDT</p>" +
        '<p class="muted">Condition: ' +
        escapeHtml(book.condition) +
        "</p>" +
        '<p><a href="/books">Browse on the books page</a></p>' +
        "</div></article>",
    )
    .join("");

  profilePanel.classList.remove("hidden");
  reviewsPanel.classList.remove("hidden");
  foodsPanel.classList.remove("hidden");
  booksPanel.classList.remove("hidden");
}

// ---------- Start ----------

(async () => {
  try {
    const id = Number(location.pathname.split("/").filter(Boolean).pop());
    if (!Number.isInteger(id) || id <= 0) {
      showMessage("Invalid seller link.");
      return;
    }

    const data = await api("/api/sellers/" + id);
    hideMessage();
    renderProfile(data);
  } catch (error) {
    showMessage(error.message);
  }
})();
