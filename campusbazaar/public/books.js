const form = document.getElementById("filter-form");
const list = document.getElementById("books-list");
const empty = document.getElementById("empty");
const resultCount = document.getElementById("result-count");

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

function formatDate(value) {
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

function conditionLabel(condition) {
  if (condition === "LIKE_NEW") return "Like new";
  if (condition === "FAIR") return "Fair";
  return "Good";
}

// ---------- Cards ----------

function cardHtml(book) {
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
    book.itemType === "OTHER" ? '<span class="tag">Other item</span>' : "",
  ].join("");

  const wasPrice =
    book.currentPrice < book.askingPrice
      ? '<span class="price-old">' + formatPrice(book.askingPrice) + " BDT</span>"
      : "";

  const drops = book._count ? book._count.priceChanges : 0;
  const dropText =
    book.currentPrice <= book.floorPrice
      ? "At the seller's floor price"
      : book.nextPriceDropAt
      ? "Next price drop: " + formatDate(book.nextPriceDropAt)
      : "";

  return (
    '<article class="food-card">' +
    photo +
    '<div class="food-body">' +
    '<div class="food-head">' +
    "<h3>" +
    escapeHtml(book.title) +
    "</h3>" +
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
    (dropText ? '<p class="muted">' + dropText + "</p>" : "") +
    (drops > 0
      ? '<p class="muted">Price dropped ' + drops + " time" + (drops === 1 ? "" : "s") + "</p>"
      : "") +
    '<p class="muted">Seller: ' +
    (book.seller
      ? '<a href="/sellers/' +
        book.seller.id +
        '">' +
        escapeHtml(book.seller.name) +
        "</a>" +
        sellerTrustText(book.seller)
      : "Unknown") +
    "</p>" +
    "</div>" +
    "</article>"
  );
}

// ---------- Load ----------

async function loadBooks() {
  const params = new URLSearchParams();

  const q = form.elements.namedItem("q").value.trim();
  const courseCode = form.elements.namedItem("courseCode").value.trim();
  const condition = form.elements.namedItem("condition").value;
  const type = form.elements.namedItem("type").value;

  if (q) params.set("q", q);
  if (courseCode) params.set("courseCode", courseCode);
  if (condition) params.set("condition", condition);
  if (type) params.set("type", type);

  try {
    const data = await api("/api/books?" + params.toString());
    const books = data.books;

    list.innerHTML = books.map(cardHtml).join("");
    empty.classList.toggle("hidden", books.length > 0);
    resultCount.textContent =
      books.length === 1
        ? "1 listing found"
        : books.length + " listings found";
  } catch (error) {
    list.innerHTML = "";
    empty.classList.remove("hidden");
    empty.textContent = error.message;
    resultCount.textContent = "";
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  loadBooks();
});

document.getElementById("reset-btn").addEventListener("click", () => {
  form.reset();
  loadBooks();
});

loadBooks();
