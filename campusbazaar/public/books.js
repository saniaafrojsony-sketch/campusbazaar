const form = document.getElementById("filter-form");
const list = document.getElementById("books-list");
const empty = document.getElementById("empty");
const resultCount = document.getElementById("result-count");
const message = document.getElementById("message");

let currentUser = null;

// ---------- Helpers ----------

function showMessage(text, type = "error") {
  if (!message) return;
  message.textContent = text;
  message.className = "message" + (type === "success" ? " success" : "");
}

function hideMessage() {
  if (!message) return;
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

// ---------- Cards (built with textContent, never user innerHTML) ----------

function buildBookCard(book) {
  const card = document.createElement("article");
  card.className = "food-card";

  if (book.photoUrl) {
    const img = document.createElement("img");
    img.className = "food-photo";
    img.src = book.photoUrl;
    img.alt = "";
    img.addEventListener("error", () => {
      img.style.display = "none";
    });
    card.appendChild(img);
  }

  const body = document.createElement("div");
  body.className = "food-body";

  const head = document.createElement("div");
  head.className = "food-head";

  const h3 = document.createElement("h3");
  h3.textContent = book.title;
  head.appendChild(h3);

  const badge = document.createElement("span");
  const isReserved = book.status === "RESERVED";
  badge.className = "badge " + (isReserved ? "badge-sold-out" : "badge-open");
  badge.textContent = isReserved ? "Reserved" : "Open";
  head.appendChild(badge);
  body.appendChild(head);

  const tags = document.createElement("p");
  tags.className = "tags";

  if (book.courseCode) {
    const t = document.createElement("span");
    t.className = "tag";
    t.textContent = book.courseCode;
    tags.appendChild(t);
  }

  const condTag = document.createElement("span");
  condTag.className = "tag";
  condTag.textContent = conditionLabel(book.condition);
  tags.appendChild(condTag);

  if (book.pickupPoint) {
    const pickTag = document.createElement("span");
    pickTag.className = "tag";
    pickTag.textContent = "Pickup: " + book.pickupPoint;
    tags.appendChild(pickTag);
  }

  if (book.itemType === "OTHER") {
    const typeTag = document.createElement("span");
    typeTag.className = "tag";
    typeTag.textContent = "Other item";
    tags.appendChild(typeTag);
  }

  body.appendChild(tags);

  const priceLine = document.createElement("p");
  priceLine.className = "price-line";

  const cur = document.createElement("span");
  cur.className = "food-price";
  cur.textContent = formatPrice(book.currentPrice) + " BDT";
  priceLine.appendChild(cur);

  if (book.currentPrice < book.askingPrice) {
    const old = document.createElement("span");
    old.className = "price-old";
    old.textContent = formatPrice(book.askingPrice) + " BDT";
    priceLine.appendChild(old);
  }
  body.appendChild(priceLine);

  const orig = document.createElement("p");
  orig.className = "muted";
  orig.textContent =
    "Original " +
    formatPrice(book.originalPrice) +
    " BDT · Suggested " +
    formatPrice(book.suggestedPrice) +
    " BDT";
  body.appendChild(orig);

  if (!isReserved) {
    const dropText =
      book.currentPrice <= book.floorPrice
        ? "At the seller's floor price"
        : book.nextPriceDropAt
        ? "Next price drop: " + formatDate(book.nextPriceDropAt)
        : "";

    if (dropText) {
      const dropEl = document.createElement("p");
      dropEl.className = "muted";
      dropEl.textContent = dropText;
      body.appendChild(dropEl);
    }
  }

  const drops = book._count ? book._count.priceChanges : 0;
  if (drops > 0) {
    const dropsEl = document.createElement("p");
    dropsEl.className = "muted";
    dropsEl.textContent =
      "Price dropped " + drops + " time" + (drops === 1 ? "" : "s");
    body.appendChild(dropsEl);
  }

  const sellerEl = document.createElement("p");
  sellerEl.className = "muted";
  sellerEl.append("Seller: ");
  if (book.seller) {
    const link = document.createElement("a");
    link.href = "/sellers/" + book.seller.id;
    link.textContent = book.seller.name;
    sellerEl.appendChild(link);
    const rating =
      book.seller.ratingCount > 0
        ? "? " + Number(book.seller.averageRating).toFixed(1) + " (" + book.seller.ratingCount + ")"
        : "No ratings yet";
    const trust =
      book.seller.trustScore == null
        ? ""
        : " - Trust " + Number(book.seller.trustScore).toFixed(0) + "/100";
    const trustEl = document.createElement("span");
    trustEl.className = "trust-line";
    trustEl.textContent = " " + rating + trust;
    sellerEl.appendChild(trustEl);
  } else {
    sellerEl.append("Unknown");
  }
  body.appendChild(sellerEl);

  if (isReserved && book.handoverCode) {
    const codeWrap = document.createElement("p");
    codeWrap.className = "muted";
    codeWrap.textContent = "Your handover code: ";
    const codeEl = document.createElement("strong");
    codeEl.className = "handover-code";
    codeEl.textContent = book.handoverCode;
    codeWrap.appendChild(codeEl);
    body.appendChild(codeWrap);
  }

  // Action buttons: Reserve (only while OPEN and not own listing) + Watch in wishlist
  const isOwnListing =
    currentUser && book.seller && book.seller.id === currentUser.id;

  if (!isReserved && !isOwnListing) {
    const actions = document.createElement("div");
    actions.className = "card-actions";

    const reserveBtn = document.createElement("button");
    reserveBtn.type = "button";
    reserveBtn.className = "small";
    reserveBtn.textContent = "Reserve";
    reserveBtn.dataset.action = "reserve";
    reserveBtn.dataset.id = String(book.id);
    actions.appendChild(reserveBtn);

    const wishBtn = document.createElement("button");
    wishBtn.type = "button";
    wishBtn.className = "secondary small";
    wishBtn.textContent = "+ Wishlist";
    wishBtn.dataset.action = "wishlist";
    wishBtn.dataset.title = book.title;
    wishBtn.dataset.course = book.courseCode || "";
    wishBtn.dataset.price = String(book.currentPrice);
    actions.appendChild(wishBtn);

    body.appendChild(actions);
  }

  card.appendChild(body);
  return card;
}

// ---------- Load & actions ----------

async function loadBooks() {
  const params = new URLSearchParams();

  const q = form.elements.namedItem("q").value.trim();
  const courseCode = form.elements.namedItem("courseCode").value.trim();
  const condition = form.elements.namedItem("condition").value;
  const type = form.elements.namedItem("type").value;
  const minPrice = form.elements.namedItem("minPrice").value.trim();
  const maxPrice = form.elements.namedItem("maxPrice").value.trim();
  const pickup = form.elements.namedItem("pickup").value.trim();
  const sort = form.elements.namedItem("sort").value;

  if (q) params.set("q", q);
  if (courseCode) params.set("courseCode", courseCode);
  if (condition) params.set("condition", condition);
  if (type) params.set("type", type);
  if (minPrice) params.set("minPrice", minPrice);
  if (maxPrice) params.set("maxPrice", maxPrice);
  if (pickup) params.set("pickup", pickup);
  if (sort) params.set("sort", sort);

  try {
    const data = await api("/api/books?" + params.toString());
    const books = data.books;

    list.replaceChildren(...books.map((book) => buildBookCard(book)));
    empty.classList.toggle("hidden", books.length > 0);
    resultCount.textContent =
      books.length === 1
        ? "1 listing found"
        : books.length + " listings found";
  } catch (error) {
    list.replaceChildren();
    empty.classList.remove("hidden");
    empty.textContent = error.message;
    resultCount.textContent = "";
  }
}

list.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  hideMessage();
  const action = button.dataset.action;

  if (action === "reserve") {
    if (!confirm("Reserve this listing now? You will receive a 6-digit handover code.")) {
      return;
    }

    button.disabled = true;
    try {
      const res = await api("/api/books/" + button.dataset.id + "/reserve", {
        method: "POST",
      });
      const paymentHint = res.paymentId
        ? " A payment task (#" + res.paymentId + ") is ready in Payments."
        : "";
      showMessage(
        "Reserved! Your 6-digit handover code is " +
          res.handoverCode +
          "." +
          paymentHint,
        "success"
      );
      await loadBooks();
      if (typeof window.refreshNotificationBell === "function") {
        window.refreshNotificationBell();
      }
    } catch (error) {
      if (error.status === 401) {
        location.href = "/login";
        return;
      }
      showMessage(error.message);
      button.disabled = false;
    }
  } else if (action === "wishlist") {
    button.disabled = true;
    try {
      await api("/api/wishlist", {
        method: "POST",
        body: JSON.stringify({
          keyword: button.dataset.title,
          courseCode: button.dataset.course || "",
          maxPrice: Number(button.dataset.price),
        }),
      });
      showMessage("Saved to your wishlist alerts.", "success");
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

form.addEventListener("submit", (event) => {
  event.preventDefault();
  hideMessage();
  loadBooks();
});

document.getElementById("reset-btn").addEventListener("click", () => {
  form.reset();
  hideMessage();
  loadBooks();
});

(async () => {
  try {
    const me = await api("/api/me");
    currentUser = me.user;
  } catch (_error) {
    currentUser = null;
  }
  await loadBooks();
})();
