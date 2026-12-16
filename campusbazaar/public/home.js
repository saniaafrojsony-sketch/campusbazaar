const list = document.getElementById("featured-books");
const empty = document.getElementById("featured-empty");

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

function conditionLabel(condition) {
  if (condition === "LIKE_NEW") return "Like new";
  if (condition === "FAIR") return "Fair";
  return "Good";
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
  ].join("");

  const wasPrice =
    book.currentPrice < book.askingPrice
      ? '<span class="price-old">' + formatPrice(book.askingPrice) + " BDT</span>"
      : "";

  return (
    '<article class="food-card">' +
    photo +
    '<div class="food-body">' +
    "<h3>" +
    escapeHtml(book.title) +
    "</h3>" +
    '<p class="tags">' +
    tags +
    "</p>" +
    '<p class="price-line"><span class="food-price">' +
    formatPrice(book.currentPrice) +
    " BDT</span>" +
    wasPrice +
    "</p>" +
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

(async () => {
  try {
    const response = await fetch("/api/books");
    const data = await response.json();

    const books = data.books.slice(0, 3);
    list.innerHTML = books.map(cardHtml).join("");
    empty.classList.toggle("hidden", books.length > 0);
  } catch (error) {
    empty.textContent = "Could not load listings right now.";
    empty.classList.remove("hidden");
  }
})();
