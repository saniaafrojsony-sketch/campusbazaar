const message = document.getElementById("message");
const notAdmin = document.getElementById("not-admin");
const dashBody = document.getElementById("dash-body");
const monthlyBody = document.getElementById("monthly-body");
const topSellersList = document.getElementById("top-sellers-list");
const emptySellers = document.getElementById("empty-sellers");
const popularCategoriesList = document.getElementById(
  "popular-categories-list"
);
const emptyCategories = document.getElementById("empty-categories");

function showMessage(text, type = "error") {
  message.textContent = text;
  message.className = "message" + (type === "success" ? " success" : "");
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

function money(value) {
  return (
    Number(value || 0).toLocaleString(undefined, {
      maximumFractionDigits: 2,
    }) + " BDT"
  );
}

async function loadDashboard() {
  const data = await api("/api/admin/dashboard");
  const s = data.stats;

  document.getElementById("stat-users").textContent = String(s.totalUsers);
  document.getElementById("stat-listings").textContent = String(
    s.activeListings
  );
  document.getElementById("stat-orders").textContent = String(s.totalOrders);
  document.getElementById("stat-reports").textContent = String(s.openReports);
  document.getElementById("stat-fees").textContent = money(s.paymentFeeIncome);
  document.getElementById("stat-queue").textContent = String(
    s.pendingQueueCount
  );

  const roles = s.usersByRole || {};
  document.getElementById("role-breakdown").textContent =
    `${roles.STUDENT || 0} students · ${roles.SELLER || 0} sellers · ${roles.ADMIN || 0} admin` +
    ` · ${s.openFoods} open food + ${s.openBooks} open books (${s.reservedBooks} reserved)`;

  // Monthly table
  const monthRows = data.monthlyAnalytics.map((m) => {
    const tr = document.createElement("tr");

    const c1 = document.createElement("td");
    const st = document.createElement("strong");
    st.textContent = m.label;
    c1.appendChild(st);

    const c2 = document.createElement("td");
    c2.textContent = String(m.paymentsCount);

    const c3 = document.createElement("td");
    c3.textContent = String(m.ordersCount);

    const c4 = document.createElement("td");
    c4.textContent = money(m.grossVolume);

    const c5 = document.createElement("td");
    c5.textContent = money(m.feeIncome);

    tr.append(c1, c2, c3, c4, c5);
    return tr;
  });
  monthlyBody.replaceChildren(...monthRows);

  // Top sellers
  const sellerItems = data.topSellers.map((sel) => {
    const li = document.createElement("li");
    li.className = "ranked-item";

    const left = document.createElement("div");
    const nameEl = document.createElement("strong");
    nameEl.textContent = sel.name;
    const subEl = document.createElement("div");
    subEl.className = "muted";
    subEl.textContent = `${sel.email} · ${sel.completedCount} completed`;
    left.append(nameEl, subEl);

    const right = document.createElement("strong");
    right.className = "food-price";
    right.textContent = money(sel.grossSales);

    li.append(left, right);
    return li;
  });
  topSellersList.replaceChildren(...sellerItems);
  emptySellers.classList.toggle("hidden", sellerItems.length > 0);

  // Popular categories
  const catItems = data.popularCategories.map((cat) => {
    const li = document.createElement("li");
    li.className = "ranked-item";

    const labelEl = document.createElement("span");
    labelEl.textContent = cat.category;

    const countBadge = document.createElement("span");
    countBadge.className = "tag";
    countBadge.textContent =
      cat.count === 1 ? "1 listing" : cat.count + " listings";

    li.append(labelEl, countBadge);
    return li;
  });
  popularCategoriesList.replaceChildren(...catItems);
  emptyCategories.classList.toggle("hidden", catItems.length > 0);
}

document.getElementById("logout-btn").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST" });
  } catch (_error) {
    // Redirect regardless.
  }
  location.href = "/login";
});

(async () => {
  try {
    const me = await api("/api/me");
    if (!me.user) {
      location.href = "/login";
      return;
    }

    document.getElementById("who").textContent = me.user.name;

    if (me.user.role !== "ADMIN") {
      notAdmin.classList.remove("hidden");
      return;
    }

    dashBody.classList.remove("hidden");
    await loadDashboard();
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
  }
})();
