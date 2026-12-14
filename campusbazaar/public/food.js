const form = document.getElementById("filter-form");
const list = document.getElementById("food-list");
const empty = document.getElementById("empty");
const resultCount = document.getElementById("result-count");

let foods = [];

// ---------- Helpers ----------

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

function formatTime(value) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function categoryLabel(category) {
  if (category === "MAIN") return "Main dish";
  if (category === "SNACK") return "Snack";
  if (category === "DESSERT") return "Dessert";
  if (category === "DRINK") return "Drink";
  return "Other";
}

// ---------- Cards ----------

function cardHtml(food) {
  const soldOut = food.status === "SOLD_OUT";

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

  const badge = soldOut
    ? '<span class="badge badge-sold-out">Sold out</span>'
    : '<span class="badge badge-open">' +
      food.quantityLeft +
      " left</span>";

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
    escapeHtml(food.seller ? food.seller.name : "Unknown") +
    "</p>" +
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
    visible.length === 1 ? "1 listing found" : visible.length + " listings found";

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

form.addEventListener("submit", (event) => {
  event.preventDefault();
  loadFoods();
});

form.elements.namedItem("hideSoldOut").addEventListener("change", renderFoods);

document.getElementById("reset-btn").addEventListener("click", () => {
  form.reset();
  loadFoods();
});

loadFoods();
