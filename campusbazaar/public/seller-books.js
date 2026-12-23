const form = document.getElementById("book-form");
const message = document.getElementById("message");
const dashBody = document.getElementById("dash-body");
const notSeller = document.getElementById("not-seller");
const activeList = document.getElementById("active-list");
const historyList = document.getElementById("history-list");
const emptyActive = document.getElementById("empty-active");
const emptyHistory = document.getElementById("empty-history");
const formTitle = document.getElementById("form-title");
const submitButton = document.getElementById("submit-btn");
const cancelButton = document.getElementById("cancel-edit");
const priceHint = document.getElementById("price-hint");

const fields = {
  title: form.elements.namedItem("title"),
  photoUrl: form.elements.namedItem("photoUrl"),
  itemType: form.elements.namedItem("itemType"),
  courseCode: form.elements.namedItem("courseCode"),
  condition: form.elements.namedItem("condition"),
  pickupPoint: form.elements.namedItem("pickupPoint"),
  originalPrice: form.elements.namedItem("originalPrice"),
  askingPrice: form.elements.namedItem("askingPrice"),
  floorPrice: form.elements.namedItem("floorPrice"),
};

let books = [];
let settings = null;
let editingId = null;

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

function conditionLabel(condition) {
  if (condition === "LIKE_NEW") return "Like new";
  if (condition === "FAIR") return "Fair";
  return "Good";
}

function statusLabel(status) {
  if (status === "RESERVED") return "Reserved";
  return status === "OPEN" ? "Open" : "Closed";
}

// ---------- Price hint ----------

function updatePriceHint() {
  if (!settings) return;

  const original = Number(fields.originalPrice.value);
  const condition = fields.condition.value;

  if (!Number.isFinite(original) || original <= 0) {
    priceHint.textContent = "";
    return;
  }

  const factor =
    condition === "LIKE_NEW"
      ? settings.likeNewFactor
      : condition === "FAIR"
      ? settings.fairFactor
      : settings.goodFactor;

  const suggested = Math.round(original * factor * 100) / 100;

  priceHint.textContent =
    "Suggested resale price: " +
    formatPrice(suggested) +
    " BDT (" +
    Math.round(factor * 100) +
    "% of original for " +
    conditionLabel(condition).toLowerCase() +
    ").";
}

fields.originalPrice.addEventListener("input", updatePriceHint);
fields.condition.addEventListener("change", updatePriceHint);

// ---------- Form ----------

function resetForm() {
  form.reset();
  editingId = null;
  fields.itemType.value = "BOOK";
  fields.condition.value = "GOOD";
  updatePriceHint();

  formTitle.textContent = "List a book or item";
  submitButton.textContent = "Create listing";
  cancelButton.classList.add("hidden");
}

function startEdit(id) {
  const book = books.find((item) => item.id === id);
  if (!book) return;

  editingId = id;
  fields.title.value = book.title;
  fields.photoUrl.value = book.photoUrl || "";
  fields.itemType.value = book.itemType;
  fields.courseCode.value = book.courseCode || "";
  fields.condition.value = book.condition;
  if (fields.pickupPoint) fields.pickupPoint.value = book.pickupPoint || "";
  fields.originalPrice.value = book.originalPrice;
  fields.askingPrice.value = book.askingPrice;
  fields.floorPrice.value = book.floorPrice;
  updatePriceHint();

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
    title: fields.title.value.trim(),
    photoUrl: fields.photoUrl.value.trim(),
    itemType: fields.itemType.value,
    courseCode: fields.courseCode.value.trim(),
    condition: fields.condition.value,
    pickupPoint: fields.pickupPoint ? fields.pickupPoint.value.trim() : "",
    originalPrice: Number(fields.originalPrice.value),
    askingPrice: Number(fields.askingPrice.value),
    floorPrice: Number(fields.floorPrice.value),
  };

  const wasEditing = editingId !== null;
  submitButton.disabled = true;

  try {
    if (wasEditing) {
      await api("/api/seller/books/" + editingId, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    } else {
      await api("/api/seller/books", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    }

    resetForm();
    await loadBooks();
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

function dropText(book) {
  if (book.status !== "OPEN") {
    return "";
  }

  if (book.currentPrice <= book.floorPrice) {
    return "At floor price";
  }

  if (!book.nextPriceDropAt) {
    return "";
  }

  return (
    "Next drop: " +
    formatTime(book.nextPriceDropAt) +
    " (" +
    book.weeklyDropPercent +
    "% off)"
  );
}

function cardHtml(book, showActions) {
  const statusClass =
    book.status === "OPEN"
      ? "open"
      : book.status === "RESERVED"
      ? "sold-out"
      : "closed";

  const photo = book.photoUrl
    ? '<img class="food-photo" src="' +
      escapeHtml(book.photoUrl) +
      '" alt="" onerror="this.style.display=\'none\'" />'
    : "";

  const tags = [
    book.courseCode
      ? '<span class="tag">' + escapeHtml(book.courseCode) + "</span>"
      : "",
    '<span class="tag">' + conditionLabel(book.condition) + "</span>",
    book.pickupPoint
      ? '<span class="tag">Pickup: ' + escapeHtml(book.pickupPoint) + "</span>"
      : "",
    book.itemType === "OTHER" ? '<span class="tag">Other item</span>' : "",
  ].join("");

  const wasPrice =
    book.currentPrice < book.askingPrice
      ? '<span class="price-old">' + formatPrice(book.askingPrice) + " BDT</span>"
      : "";

  const actions = showActions
    ? '<div class="card-actions">' +
      '<button type="button" class="small" data-action="edit" data-id="' +
      book.id +
      '">Edit</button>' +
      '<button type="button" class="secondary small" data-action="close" data-id="' +
      book.id +
      '">Close</button>' +
      "</div>"
    : "";

  return (
    '<article class="food-card">' +
    photo +
    '<div class="food-body">' +
    '<div class="food-head">' +
    "<h3>" +
    escapeHtml(book.title) +
    "</h3>" +
    '<span class="badge badge-' +
    statusClass +
    '">' +
    statusLabel(book.status) +
    "</span>" +
    "</div>" +
    '<p class="tags">' +
    tags +
    "</p>" +
    '<p class="price-line"><span class="food-price">' +
    formatPrice(book.currentPrice) +
    " BDT</span>" +
    wasPrice +
    "</p>" +
    '<p class="muted">Original ' +
    formatPrice(book.originalPrice) +
    " BDT · Suggested " +
    formatPrice(book.suggestedPrice) +
    " BDT</p>" +
    '<p class="muted">Floor price: ' +
    formatPrice(book.floorPrice) +
    " BDT</p>" +
    (dropText(book) ? '<p class="muted">' + dropText(book) + "</p>" : "") +
    actions +
    "</div>" +
    "</article>"
  );
}

function renderBooks() {
  const active = books.filter(
    (book) => book.status === "OPEN" || book.status === "RESERVED"
  );
  const history = books.filter(
    (book) => book.status !== "OPEN" && book.status !== "RESERVED"
  );

  activeList.innerHTML = active
    .map((book) => cardHtml(book, book.status === "OPEN"))
    .join("");
  historyList.innerHTML = history
    .map((book) => cardHtml(book, false))
    .join("");

  emptyActive.classList.toggle("hidden", active.length > 0);
  emptyHistory.classList.toggle("hidden", history.length > 0);
}

async function loadBooks() {
  const data = await api("/api/seller/books");
  books = data.books;
  renderBooks();
}

async function closeListing(id) {
  if (!confirm("Close this listing now? Students will no longer see it.")) {
    return;
  }

  try {
    await api("/api/seller/books/" + id + "/close", { method: "PATCH" });
    await loadBooks();
    showMessage("Listing closed.", "success");
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
  }
}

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
    const me = await api("/api/me");
    if (!me.user) {
      location.href = "/login";
      return;
    }

    document.getElementById("who").textContent = me.user.name;

    if (me.user.role !== "SELLER") {
      notSeller.classList.remove("hidden");
      return;
    }

    const data = await api("/api/settings");
    settings = data.settings;

    dashBody.classList.remove("hidden");
    resetForm();
    await loadBooks();
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
  }
})();
