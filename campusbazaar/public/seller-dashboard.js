const form = document.getElementById("listing-form");
const message = document.getElementById("message");
const dashBody = document.getElementById("dash-body");
const notSeller = document.getElementById("not-seller");
const activeList = document.getElementById("active-list");
const historyList = document.getElementById("history-list");
const emptyActive = document.getElementById("empty-active");
const emptyHistory = document.getElementById("empty-history");
const ordersList = document.getElementById("orders-list");
const emptyOrders = document.getElementById("empty-orders");
const formTitle = document.getElementById("form-title");
const submitButton = document.getElementById("submit-btn");
const cancelButton = document.getElementById("cancel-edit");
const trustSummary = document.getElementById("trust-summary");
const publicProfileLink = document.getElementById("public-profile-link");

const fields = {
  name: form.elements.namedItem("name"),
  photoUrl: form.elements.namedItem("photoUrl"),
  price: form.elements.namedItem("price"),
  quantityCap: form.elements.namedItem("quantityCap"),
  category: form.elements.namedItem("category"),
  pickupPoint: form.elements.namedItem("pickupPoint"),
  maxPerOrder: form.elements.namedItem("maxPerOrder"),
  consumeWithinHours: form.elements.namedItem("consumeWithinHours"),
  isHalal: form.elements.namedItem("isHalal"),
  isVeg: form.elements.namedItem("isVeg"),
  orderCutoff: form.elements.namedItem("orderCutoff"),
  pickupStart: form.elements.namedItem("pickupStart"),
  pickupEnd: form.elements.namedItem("pickupEnd"),
};

const allergenBoxes = form.querySelectorAll('input[name="allergens"]');

let foods = [];
let orders = [];
let editingId = null;
let defaultMaxPerOrder = 5;

// ---------- Helpers ----------

function selectedAllergens() {
  return Array.from(allergenBoxes)
    .filter((box) => box.checked)
    .map((box) => box.value);
}

function checkAllergens(list) {
  const saved = Array.isArray(list) ? list : [];
  allergenBoxes.forEach((box) => {
    box.checked = saved.includes(box.value);
  });
}

function categoryLabel(category) {
  if (category === "MAIN") return "Main dish";
  if (category === "SNACK") return "Snack";
  if (category === "DESSERT") return "Dessert";
  if (category === "DRINK") return "Drink";
  return "Other";
}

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

function starsText(stars) {
  const count = Math.max(0, Math.min(5, Number(stars) || 0));
  return "★".repeat(count) + "☆".repeat(5 - count);
}

function renderTrust(user) {
  publicProfileLink.href = "/sellers/" + user.id;
  const hasRating = user.ratingCount > 0;
  trustSummary.innerHTML = [
    '<div class="stat-card"><strong>' +
      (hasRating ? Number(user.averageRating).toFixed(1) + " / 5" : "-") +
      "</strong><span>Average rating (" +
      Number(user.ratingCount || 0) +
      " review" +
      (Number(user.ratingCount || 0) === 1 ? "" : "s") +
      ")</span></div>",
    '<div class="stat-card"><strong>' +
      Number(user.trustScore == null ? 100 : user.trustScore).toFixed(1) +
      " / 100</strong><span>Trust score</span></div>",
  ].join("");
}

// datetime-local inputs need local time in YYYY-MM-DDTHH:mm form.
function toLocalInput(date) {
  const pad = (number) => String(number).padStart(2, "0");
  return [
    date.getFullYear(),
    "-",
    pad(date.getMonth() + 1),
    "-",
    pad(date.getDate()),
    "T",
    pad(date.getHours()),
    ":",
    pad(date.getMinutes()),
  ].join("");
}

// ---------- Form ----------

function setDefaultTimes() {
  const now = Date.now();
  fields.orderCutoff.value = toLocalInput(new Date(now + 2 * 60 * 60 * 1000));
  fields.pickupStart.value = toLocalInput(new Date(now + 3 * 60 * 60 * 1000));
  fields.pickupEnd.value = toLocalInput(new Date(now + 5 * 60 * 60 * 1000));
}

function resetForm() {
  form.reset();
  editingId = null;
  setDefaultTimes();
  checkAllergens([]);
  fields.pickupPoint.value = "Campus";
  fields.category.value = "MAIN";
  fields.maxPerOrder.value = defaultMaxPerOrder;
  formTitle.textContent = "Create a food listing";
  submitButton.textContent = "Create listing";
  cancelButton.classList.add("hidden");
}

function startEdit(id) {
  const food = foods.find((item) => item.id === id);
  if (!food) return;

  editingId = id;
  fields.name.value = food.name;
  fields.photoUrl.value = food.photoUrl || "";
  fields.price.value = food.price;
  fields.quantityCap.value = food.quantityCap;
  fields.category.value = food.category || "OTHER";
  fields.pickupPoint.value = food.pickupPoint || "Campus";
  fields.maxPerOrder.value = food.maxPerOrder || defaultMaxPerOrder;
  fields.consumeWithinHours.value = food.consumeWithinHours || "";
  checkAllergens(food.allergens);
  fields.isHalal.checked = food.isHalal;
  fields.isVeg.checked = food.isVeg;
  fields.orderCutoff.value = toLocalInput(new Date(food.orderCutoff));
  fields.pickupStart.value = toLocalInput(new Date(food.pickupStart));
  fields.pickupEnd.value = toLocalInput(new Date(food.pickupEnd));

  formTitle.textContent = "Edit listing";
  submitButton.textContent = "Save changes";
  cancelButton.classList.remove("hidden");
  hideMessage();
  form.scrollIntoView({ behavior: "smooth", block: "start" });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideMessage();

  const payload = {
    name: fields.name.value.trim(),
    photoUrl: fields.photoUrl.value.trim(),
    price: Number(fields.price.value),
    quantityCap: Number(fields.quantityCap.value),
    category: fields.category.value,
    pickupPoint: fields.pickupPoint.value.trim(),
    maxPerOrder: Number(fields.maxPerOrder.value),
    consumeWithinHours: fields.consumeWithinHours.value.trim(),
    allergens: selectedAllergens(),
    isHalal: fields.isHalal.checked,
    isVeg: fields.isVeg.checked,
    // datetime-local inputs have no timezone; send real timestamps instead.
    orderCutoff: new Date(fields.orderCutoff.value).toISOString(),
    pickupStart: new Date(fields.pickupStart.value).toISOString(),
    pickupEnd: new Date(fields.pickupEnd.value).toISOString(),
  };

  const wasEditing = editingId !== null;
  submitButton.disabled = true;

  try {
    if (wasEditing) {
      await api("/api/seller/foods/" + editingId, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    } else {
      await api("/api/seller/foods", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    }

    resetForm();
    await loadFoods();
    showMessage(
      wasEditing ? "Listing updated." : "Listing created.",
      "success"
    );
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
  } finally {
    submitButton.disabled = false;
  }
});

cancelButton.addEventListener("click", () => {
  resetForm();
  hideMessage();
});

// ---------- Listings ----------

function statusLabel(status) {
  if (status === "SOLD_OUT") return "Sold out";
  if (status === "CLOSED") return "Closed";
  return "Open";
}

function cardHtml(food, showActions) {
  const statusClass = food.status.toLowerCase().replace("_", "-");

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
    ? '<p class="muted">Allergens: ' +
      escapeHtml(food.allergens.join(", ")) +
      "</p>"
    : "";

  const actions = showActions
    ? '<div class="card-actions">' +
      '<button type="button" class="small" data-action="edit" data-id="' +
      food.id +
      '">Edit</button>' +
      '<button type="button" class="secondary small" data-action="close" data-id="' +
      food.id +
      '">Close</button>' +
      "</div>"
    : "";

  return (
    '<article class="food-card">' +
    photo +
    '<div class="food-body">' +
    '<div class="food-head">' +
    "<h3>" +
    escapeHtml(food.name) +
    "</h3>" +
    '<span class="badge badge-' +
    statusClass +
    '">' +
    statusLabel(food.status) +
    "</span>" +
    "</div>" +
    '<p class="food-price">' +
    formatPrice(food.price) +
    " BDT</p>" +
    '<p class="muted">' +
    food.quantityLeft +
    " of " +
    food.quantityCap +
    " left</p>" +
    (tags ? '<p class="tags">' + tags + "</p>" : "") +
    allergens +
    (food.consumeWithinHours
      ? '<p class="muted">Consume within ' +
        food.consumeWithinHours +
        " hour" +
        (food.consumeWithinHours === 1 ? "" : "s") +
        "</p>"
      : "") +
    '<p class="muted">Pickup point: ' +
    escapeHtml(food.pickupPoint || "Campus") +
    " · max " +
    (food.maxPerOrder || 1) +
    " per order</p>" +
    '<p class="muted">Orders close: ' +
    formatTime(food.orderCutoff) +
    "</p>" +
    '<p class="muted">Pickup: ' +
    formatTime(food.pickupStart) +
    " – " +
    formatTime(food.pickupEnd) +
    "</p>" +
    actions +
    "</div>" +
    "</article>"
  );
}

function renderFoods() {
  const active = foods.filter((food) => food.status === "OPEN");
  const history = foods.filter((food) => food.status !== "OPEN");

  activeList.innerHTML = active.map((food) => cardHtml(food, true)).join("");
  historyList.innerHTML = history
    .map((food) => cardHtml(food, false))
    .join("");

  emptyActive.classList.toggle("hidden", active.length > 0);
  emptyHistory.classList.toggle("hidden", history.length > 0);
}

async function loadFoods() {
  const data = await api("/api/seller/foods");
  foods = data.foods;
  renderFoods();
}

async function closeListing(id) {
  if (!confirm("Close this listing now? Students will no longer see it.")) {
    return;
  }

  try {
    await api("/api/seller/foods/" + id + "/close", { method: "PATCH" });
    await loadFoods();
    showMessage("Listing closed.", "success");
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
  }
}

// ---------- Orders ----------

function orderStatusLabel(status) {
  if (status === "COMPLETED") return "Completed";
  if (status === "NO_SHOW") return "No-show";
  if (status === "CANCELLED") return "Cancelled";
  return "Waiting";
}

function orderCardHtml(order) {
  const waiting = order.status === "PLACED";
  const pickupEnded = new Date(order.pickupEnd) <= new Date();

  const actions = waiting
    ? '<div class="card-actions">' +
      '<input class="qty-input" type="text" inputmode="numeric" maxlength="6" placeholder="6-digit code" data-code="' +
      order.id +
      '" />' +
      '<button type="button" class="small" data-action="verify" data-id="' +
      order.id +
      '">Verify</button>' +
      "</div>" +
      (pickupEnded
        ? '<div class="card-actions">' +
          '<button type="button" class="secondary small" data-action="no-show" data-id="' +
          order.id +
          '">Mark no-show</button>' +
          "</div>"
        : "")
    : "";

  const badgeClass =
    order.status === "PLACED" || order.status === "COMPLETED"
      ? "badge-open"
      : "badge-closed";

  return (
    '<article class="food-card">' +
    '<div class="food-body">' +
    '<div class="food-head">' +
    "<h3>" +
    escapeHtml(order.itemName) +
    "</h3>" +
    '<span class="badge ' +
    badgeClass +
    '">' +
    orderStatusLabel(order.status) +
    "</span>" +
    "</div>" +
    '<p class="food-price">' +
    formatPrice(order.totalAmount) +
    " BDT</p>" +
    '<p class="muted">' +
    order.quantity +
    " × " +
    formatPrice(order.unitPrice) +
    " BDT</p>" +
    '<p class="muted">Student: ' +
    escapeHtml(order.student ? order.student.name : "Unknown") +
    "</p>" +
    '<p class="muted">' +
    escapeHtml(order.student ? order.student.email : "") +
    "</p>" +
    (order.rating
      ? '<p class="muted">Student rating: ' +
        starsText(order.rating.stars) +
        " (" +
        order.rating.stars +
        "/5)" +
        (order.rating.comment
          ? " - " + escapeHtml(order.rating.comment)
          : "") +
        "</p>"
      : "") +
    '<p class="muted">Pickup: ' +
    formatTime(order.pickupStart) +
    " – " +
    formatTime(order.pickupEnd) +
    "</p>" +
    actions +
    "</div>" +
    "</article>"
  );
}

function renderOrders() {
  const active = orders.filter((order) => order.status === "PLACED");
  const past = orders
    .filter((order) => order.status !== "PLACED")
    .slice(-10)
    .reverse();
  const visible = active.concat(past);

  ordersList.innerHTML = visible.map(orderCardHtml).join("");
  emptyOrders.classList.toggle("hidden", visible.length > 0);
}

async function loadOrders() {
  const data = await api("/api/seller/orders");
  orders = data.orders;
  renderOrders();
}

ordersList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const id = Number(button.dataset.id);

  if (button.dataset.action === "verify") {
    const input = ordersList.querySelector('input[data-code="' + id + '"]');
    const code = input ? input.value.trim() : "";

    if (!/^\d{6}$/.test(code)) {
      showMessage("Enter the 6-digit handover code.");
      return;
    }

    hideMessage();
    button.disabled = true;

    try {
      await api("/api/seller/orders/" + id + "/verify", {
        method: "PATCH",
        body: JSON.stringify({ code }),
      });
      showMessage("Order completed.", "success");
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
  }

  if (button.dataset.action === "no-show") {
    if (
      !confirm(
        "Mark this order as a no-show? The student's missed pickup count goes up."
      )
    ) {
      return;
    }

    hideMessage();
    button.disabled = true;

    try {
      await api("/api/seller/orders/" + id + "/no-show", { method: "PATCH" });
      showMessage("Order marked as a no-show.", "success");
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
  }
});

// One click handler for both lists.
function handleListClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const id = Number(button.dataset.id);
  if (button.dataset.action === "edit") {
    startEdit(id);
  } else if (button.dataset.action === "close") {
    closeListing(id);
  }
}

activeList.addEventListener("click", handleListClick);
historyList.addEventListener("click", handleListClick);

// Refresh once a minute so listings close on time and new orders appear
// without a page reload.
setInterval(() => {
  loadFoods().catch(() => {});
  loadOrders().catch(() => {});
}, 60 * 1000);

// ---------- Log out ----------

document.getElementById("logout-btn").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST" });
  } catch (error) {
    // Even if the request fails, send the user to the login page.
  }
  location.href = "/login";
});

// The admin sets the allowed price range. Keep the form hints in sync.
async function applyPriceLimits() {
  try {
    const data = await api("/api/settings");
    fields.price.min = data.settings.minFoodPrice;
    fields.price.max = data.settings.maxFoodPrice;
    fields.price.title =
      "Between " +
      data.settings.minFoodPrice +
      " and " +
      data.settings.maxFoodPrice +
      " BDT";

    // New listings start with the admin's default per-order limit.
    defaultMaxPerOrder = data.settings.defaultMaxPerOrder || 5;
    if (!editingId) {
      fields.maxPerOrder.value = defaultMaxPerOrder;
    }
  } catch (error) {
    // The server still checks the price, so this is safe to ignore.
  }
}

// ---------- Start ----------

(async () => {
  try {
    const data = await api("/api/me");
    const user = data.user;

    if (!user) {
      location.href = "/login";
      return;
    }

    document.getElementById("who").textContent = user.name;

    if (user.role !== "SELLER") {
      notSeller.classList.remove("hidden");
      return;
    }

    dashBody.classList.remove("hidden");
    renderTrust(user);
    resetForm();
    await applyPriceLimits();
    await loadFoods();
    await loadOrders();
    // Refresh trust numbers after orders/ratings may have changed them.
    try {
      const fresh = await api("/api/me");
      if (fresh.user) renderTrust(fresh.user);
    } catch (error) {
      // The server still shows trust on the public profile and listings.
    }
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
  }
})();
