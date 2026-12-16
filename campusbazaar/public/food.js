const form = document.getElementById("filter-form");
const list = document.getElementById("food-list");
const empty = document.getElementById("empty");
const resultCount = document.getElementById("result-count");
const message = document.getElementById("message");

let foods = [];
let currentUser = null;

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

function categoryLabel(category) {
  if (category === "MAIN") return "Main dish";
  if (category === "SNACK") return "Snack";
  if (category === "DESSERT") return "Dessert";
  if (category === "DRINK") return "Drink";
  return "Other";
}

// Allergens in this item that are saved in the student's own profile.
function matchingAllergens(food) {
  const mine = (currentUser && currentUser.allergens) || [];
  return (food.allergens || []).filter((item) => mine.includes(item));
}

// ---------- Cards ----------

function cardHtml(food) {
  const soldOut = food.status === "SOLD_OUT";
  const matches = matchingAllergens(food);

  const photo = food.photoUrl
    ? '<img class="food-photo" src="' +
      escapeHtml(food.photoUrl) +
      '" alt="" onerror="this.style.display=\'none\'" />'
    : "";

  const tags = [
    '<span class="tag">' + categoryLabel(food.category) + "</span>",
    food.isHalal ? '<span class="tag">Halal</span>' : "",
    food.isVeg ? '<span class="tag">Veg</span>' : "",
  ].join("");

  const allergens = (food.allergens || []).length
    ? '<p class="muted">Contains: ' +
      escapeHtml(food.allergens.join(", ")) +
      "</p>"
    : "";

  const warning = matches.length
    ? '<p class="warning">This item contains ' +
      escapeHtml(matches.join(", ")) +
      ", which you saved as your allergen.</p>"
    : "";

  const badge = soldOut
    ? '<span class="badge badge-sold-out">Sold out</span>'
    : '<span class="badge badge-open">' +
      food.quantityLeft +
      " left</span>";

  const orderBox = soldOut
    ? ""
    : '<div class="card-actions">' +
      '<input class="qty-input" type="number" min="1" max="' +
      food.maxPerOrder +
      '" value="1" aria-label="Quantity" data-qty="' +
      food.id +
      '" />' +
      '<button type="button" class="small" data-action="order" data-id="' +
      food.id +
      '">Pre-order</button>' +
      "</div>";

  return (
    '<article class="food-card">' +
    photo +
    '<div class="food-body">' +
    '<div class="food-head">' +
    "<h3>" +
    escapeHtml(food.name) +
    "</h3>" +
    badge +
    "</div>" +
    '<p class="food-price">' +
    formatPrice(food.price) +
    " BDT</p>" +
    '<p class="tags">' +
    tags +
    "</p>" +
    allergens +
    warning +
    (food.consumeWithinHours
      ? '<p class="muted">Eat within ' +
        food.consumeWithinHours +
        " hour" +
        (food.consumeWithinHours === 1 ? "" : "s") +
        " of pickup</p>"
      : "") +
    '<p class="muted">Pickup: ' +
    escapeHtml(food.pickupPoint) +
    "</p>" +
    '<p class="muted">' +
    formatTime(food.pickupStart) +
    " – " +
    formatTime(food.pickupEnd) +
    "</p>" +
    '<p class="muted">Orders close ' +
    formatTime(food.orderCutoff) +
    " · up to " +
    food.maxPerOrder +
    " per order</p>" +
    '<p class="muted">Seller: ' +
    (food.seller
      ? '<a href="/sellers/' +
        food.seller.id +
        '">' +
        escapeHtml(food.seller.name) +
        "</a>" +
        sellerTrustText(food.seller)
      : "Unknown") +
    "</p>" +
    orderBox +
    "</div>" +
    "</article>"
  );
}

// ---------- Load ----------

function renderFoods() {
  const hideSoldOut = form.elements.namedItem("hideSoldOut").checked;
  const visible = hideSoldOut
    ? foods.filter((food) => food.status !== "SOLD_OUT")
    : foods;

  list.innerHTML = visible.map(cardHtml).join("");
  empty.classList.toggle("hidden", visible.length > 0);

  resultCount.textContent =
    visible.length === 1
      ? "1 listing found"
      : visible.length + " listings found";

  if (visible.length === 0) {
    empty.textContent = "No food matches your filters yet.";
  }
}

async function loadFoods() {
  const params = new URLSearchParams();
  const text = (name) => form.elements.namedItem(name).value.trim();

  if (text("q")) params.set("q", text("q"));
  if (text("category")) params.set("category", text("category"));
  if (text("minPrice")) params.set("minPrice", text("minPrice"));
  if (text("maxPrice")) params.set("maxPrice", text("maxPrice"));
  if (text("allergen")) params.set("allergen", text("allergen"));
  if (text("pickupPoint")) params.set("pickupPoint", text("pickupPoint"));

  // datetime-local values have no timezone, so convert them to real ISO
  // timestamps before sending them to the server.
  if (text("pickupFrom")) {
    params.set("pickupFrom", new Date(text("pickupFrom")).toISOString());
  }
  if (text("pickupTo")) {
    params.set("pickupTo", new Date(text("pickupTo")).toISOString());
  }

  if (form.elements.namedItem("halal").checked) params.set("halal", "true");
  if (form.elements.namedItem("veg").checked) params.set("veg", "true");

  try {
    const data = await api("/api/foods?" + params.toString());
    foods = data.foods;
    renderFoods();
  } catch (error) {
    foods = [];
    list.innerHTML = "";
    empty.classList.remove("hidden");
    empty.textContent = error.message;
    resultCount.textContent = "";
  }
}

// ---------- Order ----------

async function placeOrder(id) {
  const food = foods.find((item) => item.id === id);
  if (!food) return;

  const input = list.querySelector('input[data-qty="' + id + '"]');
  const quantity = Number(input ? input.value : 1);

  if (!Number.isInteger(quantity) || quantity < 1) {
    showMessage("Choose a whole quantity of at least 1.");
    return;
  }

  if (quantity > food.maxPerOrder) {
    showMessage("This seller allows at most " + food.maxPerOrder + " per order.");
    return;
  }

  if (quantity > food.quantityLeft) {
    showMessage("Only " + food.quantityLeft + " left.");
    return;
  }

  // Requirement: warn before ordering when the item has a saved allergen.
  const matches = matchingAllergens(food);
  if (matches.length) {
    const ok = confirm(
      "Warning: " +
        food.name +
        " contains " +
        matches.join(", ") +
        ", which is saved in your allergen profile.\n\nOrder anyway?"
    );
    if (!ok) return;
  }

  hideMessage();

  try {
    const data = await api("/api/orders", {
      method: "POST",
      body: JSON.stringify({ foodListingId: id, quantity }),
    });

    showMessage(
      "Order placed. Your handover code is " +
        data.order.handoverCode +
        ". See it any time under My orders.",
      "success"
    );

    await loadFoods();
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
    await loadFoods();
  }
}

list.addEventListener("click", async (event) => {
  const button = event.target.closest('button[data-action="order"]');
  if (!button) return;

  button.disabled = true;
  try {
    await placeOrder(Number(button.dataset.id));
  } finally {
    button.disabled = false;
  }
});

// ---------- Filters ----------

form.addEventListener("submit", (event) => {
  event.preventDefault();
  loadFoods();
});

form.elements.namedItem("hideSoldOut").addEventListener("change", renderFoods);

document.getElementById("reset-btn").addEventListener("click", () => {
  form.reset();
  loadFoods();
});

// ---------- Start ----------

(async () => {
  try {
    const data = await api("/api/me");
    currentUser = data.user;
  } catch (error) {
    currentUser = null;
  }

  await loadFoods();
})();
