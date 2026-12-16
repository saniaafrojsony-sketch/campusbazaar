const message = document.getElementById("message");
const notLoggedIn = document.getElementById("not-logged-in");
const wishlistBody = document.getElementById("wishlist-body");
const wishlistForm = document.getElementById("wishlist-form");
const wishlistList = document.getElementById("wishlist-list");
const emptyWishlist = document.getElementById("empty-wishlist");
const needForm = document.getElementById("need-form");
const needsList = document.getElementById("needs-list");
const emptyNeeds = document.getElementById("empty-needs");

let currentUser = null;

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

function formatPrice(value) {
  return Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function buildWishlistCard(item) {
  const card = document.createElement("article");
  card.className = "food-card";

  const body = document.createElement("div");
  body.className = "food-body";

  const head = document.createElement("div");
  head.className = "food-head";

  const h3 = document.createElement("h3");
  const titleParts = [];
  if (item.keyword) titleParts.push('"' + item.keyword + '"');
  if (item.courseCode) titleParts.push(item.courseCode);
  if (!titleParts.length) titleParts.push("Any book/item");
  h3.textContent = titleParts.join(" · ");
  head.appendChild(h3);

  const countBadge = document.createElement("span");
  const matchCount = (item.matches || []).length;
  countBadge.className =
    "badge " + (matchCount > 0 ? "badge-open" : "badge-closed");
  countBadge.textContent =
    matchCount === 1 ? "1 match" : matchCount + " matches";
  head.appendChild(countBadge);
  body.appendChild(head);

  if (item.maxPrice != null) {
    const cap = document.createElement("p");
    cap.className = "muted";
    cap.textContent = "Max price: " + formatPrice(item.maxPrice) + " BDT";
    body.appendChild(cap);
  }

  if (matchCount > 0) {
    for (const match of item.matches) {
      const box = document.createElement("div");
      box.className = "match-row";

      const info = document.createElement("p");
      info.textContent =
        match.title +
        " — " +
        formatPrice(match.currentPrice) +
        " BDT" +
        (match.pickupPoint ? " (" + match.pickupPoint + ")" : "");
      box.appendChild(info);

      if (
        currentUser &&
        match.seller &&
        match.seller.id !== currentUser.id &&
        match.status === "OPEN"
      ) {
        const reserveBtn = document.createElement("button");
        reserveBtn.type = "button";
        reserveBtn.className = "small";
        reserveBtn.textContent = "Reserve";
        reserveBtn.dataset.action = "reserve-match";
        reserveBtn.dataset.bookId = String(match.id);
        box.appendChild(reserveBtn);
      }

      body.appendChild(box);
    }
  } else {
    const none = document.createElement("p");
    none.className = "muted";
    none.textContent = "No open listings match right now. You will get an alert when one is posted.";
    body.appendChild(none);
  }

  const actions = document.createElement("div");
  actions.className = "card-actions";

  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "secondary small";
  removeBtn.textContent = "Remove";
  removeBtn.dataset.action = "remove-wishlist";
  removeBtn.dataset.id = String(item.id);
  actions.appendChild(removeBtn);

  body.appendChild(actions);
  card.appendChild(body);
  return card;
}

function buildNeedCard(need) {
  const card = document.createElement("article");
  card.className = "food-card";

  const body = document.createElement("div");
  body.className = "food-body";

  const head = document.createElement("div");
  head.className = "food-head";

  const h3 = document.createElement("h3");
  h3.textContent = need.title;
  head.appendChild(h3);

  if (need.courseCode) {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = need.courseCode;
    head.appendChild(tag);
  }
  body.appendChild(head);

  if (need.maxBudget != null) {
    const budget = document.createElement("p");
    budget.className = "food-price";
    budget.textContent = "Budget: up to " + formatPrice(need.maxBudget) + " BDT";
    body.appendChild(budget);
  }

  const desc = document.createElement("p");
  desc.textContent = need.description;
  body.appendChild(desc);

  const poster = document.createElement("p");
  poster.className = "muted";
  poster.textContent = "Posted by " + (need.user ? need.user.name : "Student");
  body.appendChild(poster);

  if (need.replies && need.replies.length > 0) {
    for (const rep of need.replies) {
      const replyEl = document.createElement("p");
      replyEl.className = "muted match-row";
      const priceStr =
        rep.offeredPrice != null
          ? " (" + formatPrice(rep.offeredPrice) + " BDT)"
          : "";
      replyEl.textContent =
        (rep.responder ? rep.responder.name : "Student") +
        priceStr +
        ": " +
        rep.message;
      body.appendChild(replyEl);
    }
  }

  const actions = document.createElement("div");
  actions.className = "card-actions";

  const replyBtn = document.createElement("button");
  replyBtn.type = "button";
  replyBtn.className = "secondary small";
  replyBtn.textContent = "Respond";
  replyBtn.dataset.action = "reply-need";
  replyBtn.dataset.id = String(need.id);
  actions.appendChild(replyBtn);

  if (
    currentUser &&
    (need.userId === currentUser.id || currentUser.role === "ADMIN")
  ) {
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "secondary small";
    closeBtn.textContent = "Close";
    closeBtn.dataset.action = "close-need";
    closeBtn.dataset.id = String(need.id);
    actions.appendChild(closeBtn);
  }

  body.appendChild(actions);
  card.appendChild(body);
  return card;
}

async function loadWishlistAndNeeds() {
  const [wishData, needData] = await Promise.all([
    api("/api/wishlist"),
    api("/api/needs"),
  ]);

  wishlistList.replaceChildren(
    ...wishData.items.map((item) => buildWishlistCard(item))
  );
  emptyWishlist.classList.toggle("hidden", wishData.items.length > 0);

  needsList.replaceChildren(
    ...needData.needs.map((need) => buildNeedCard(need))
  );
  emptyNeeds.classList.toggle("hidden", needData.needs.length > 0);
}

wishlistForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideMessage();

  const btn = document.getElementById("save-wish-btn");
  btn.disabled = true;

  const fd = new FormData(wishlistForm);
  const maxRaw = String(fd.get("maxPrice") || "").trim();

  try {
    await api("/api/wishlist", {
      method: "POST",
      body: JSON.stringify({
        keyword: String(fd.get("keyword") || "").trim(),
        courseCode: String(fd.get("courseCode") || "").trim(),
        maxPrice: maxRaw ? Number(maxRaw) : null,
      }),
    });
    wishlistForm.reset();
    await loadWishlistAndNeeds();
    showMessage("Wishlist alert saved.", "success");
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
  } finally {
    btn.disabled = false;
  }
});

wishlistList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  hideMessage();
  if (button.dataset.action === "remove-wishlist") {
    button.disabled = true;
    try {
      await api("/api/wishlist/" + button.dataset.id, { method: "DELETE" });
      await loadWishlistAndNeeds();
      showMessage("Wishlist item removed.", "success");
    } catch (error) {
      showMessage(error.message);
      button.disabled = false;
    }
  } else if (button.dataset.action === "reserve-match") {
    if (!confirm("Reserve this matching book now?")) return;
    button.disabled = true;
    try {
      const res = await api(
        "/api/books/" + button.dataset.bookId + "/reserve",
        { method: "POST" }
      );
      showMessage(
        "Reserved! Handover code: " + res.handoverCode + ".",
        "success"
      );
      await loadWishlistAndNeeds();
      if (typeof window.refreshNotificationBell === "function") {
        window.refreshNotificationBell();
      }
    } catch (error) {
      showMessage(error.message);
      button.disabled = false;
    }
  }
});

needForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideMessage();

  const btn = document.getElementById("save-need-btn");
  btn.disabled = true;
  const fd = new FormData(needForm);
  const budgetRaw = String(fd.get("maxBudget") || "").trim();

  try {
    await api("/api/needs", {
      method: "POST",
      body: JSON.stringify({
        title: String(fd.get("title") || "").trim(),
        courseCode: String(fd.get("courseCode") || "").trim(),
        maxBudget: budgetRaw ? Number(budgetRaw) : null,
        description: String(fd.get("description") || "").trim(),
      }),
    });
    needForm.reset();
    await loadWishlistAndNeeds();
    showMessage("Wanted request posted to the Campus Need Board.", "success");
  } catch (error) {
    showMessage(error.message);
  } finally {
    btn.disabled = false;
  }
});

needsList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  hideMessage();
  if (button.dataset.action === "reply-need") {
    const replyText = prompt("Write your offer or reply to the student:");
    if (!replyText) return;
    const priceInput = prompt("Optional offered price in BDT (leave blank if none):");

    try {
      await api("/api/needs/" + button.dataset.id + "/replies", {
        method: "POST",
        body: JSON.stringify({
          message: replyText,
          offeredPrice:
            priceInput && priceInput.trim() ? Number(priceInput) : null,
        }),
      });
      await loadWishlistAndNeeds();
      showMessage("Reply sent to the requester.", "success");
    } catch (error) {
      showMessage(error.message);
    }
  } else if (button.dataset.action === "close-need") {
    try {
      await api("/api/needs/" + button.dataset.id + "/close", {
        method: "PATCH",
      });
      await loadWishlistAndNeeds();
      showMessage("Request closed.", "success");
    } catch (error) {
      showMessage(error.message);
    }
  }
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST" });
  } catch (_error) {
    // Still redirect to login.
  }
  location.href = "/login";
});

(async () => {
  try {
    const me = await api("/api/me");
    if (!me.user) {
      notLoggedIn.classList.remove("hidden");
      return;
    }

    currentUser = me.user;
    document.getElementById("who").textContent = me.user.name;
    wishlistBody.classList.remove("hidden");
    await loadWishlistAndNeeds();
  } catch (error) {
    showMessage(error.message);
  }
})();
