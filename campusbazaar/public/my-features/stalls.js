// Students: reserve items from a club stall and see pickup codes.
const stallSelect = document.getElementById("stall-select");
const menuPanel = document.getElementById("menu-panel");
const menuList = document.getElementById("menu-list");
const preordersList = document.getElementById("preorders-list");
const noStalls = document.getElementById("no-stalls");

let menuOpen = false;

// ---------- Stalls and menu ----------

async function loadStalls() {
  const data = await api("/api/stalls");

  stallSelect.innerHTML = data.stalls
    .map((s) => '<option value="' + s.id + '">' + escapeHtml(s.clubName) +
      " (" + escapeHtml(s.fairName) + ")</option>")
    .join("");

  noStalls.classList.toggle("hidden", data.stalls.length > 0);
  menuPanel.classList.toggle("hidden", data.stalls.length === 0);

  if (data.stalls.length > 0) {
    await loadMenu();
  }
}

async function loadMenu() {
  const data = await api("/api/stalls/" + stallSelect.value + "/menu");
  menuOpen = data.preorderOpen;

  document.getElementById("menu-title").textContent = data.stall.clubName + " menu";
  document.getElementById("closed-note").classList.toggle("hidden", menuOpen);
  document.getElementById("empty-menu").classList.toggle("hidden", data.items.length > 0);

  const closes = document.getElementById("closes-note");
  closes.classList.toggle("hidden", !data.closesAt || !menuOpen);
  if (data.closesAt) {
    closes.textContent = "Pre-orders close " + formatTime(data.closesAt) + ".";
  }

  menuList.innerHTML = data.items.map(menuCard).join("");
  document.getElementById("reserve-btn").disabled = !menuOpen;
}

function menuCard(item) {
  const soldOut = item.quantityAvailable <= 0;

  return (
    '<article class="food-card"><div class="food-body">' +
    '<div class="food-head"><h3>' + escapeHtml(item.name) + "</h3>" +
    (soldOut ? '<span class="badge badge-sold-out">Sold out</span>' : '<span class="badge badge-open">' + item.quantityAvailable + " left</span>") +
    "</div>" +
    '<p class="food-price">' + formatPrice(item.price) + " BDT</p>" +
    '<label class="muted">Quantity <input class="qty" type="number" min="0" max="' +
    item.quantityAvailable + '" value="0" data-item="' + item.id + '" ' +
    (soldOut || !menuOpen ? "disabled" : "") + " /></label>" +
    "</div></article>"
  );
}

stallSelect.addEventListener("change", () => loadMenu().catch((e) => showMessage(e.message)));

// ---------- Reserve ----------

document.getElementById("reserve-btn").addEventListener("click", async (event) => {
  const items = [...menuList.querySelectorAll(".qty")]
    .map((input) => ({ menuItemId: Number(input.dataset.item), quantity: Number(input.value) }))
    .filter((item) => item.quantity > 0);

  if (items.length === 0) {
    showMessage("Choose a quantity for at least one item.");
    return;
  }

  await runAction(event.target, () =>
    send("POST", "/api/stalls/" + stallSelect.value + "/pre-orders", { items }),
    "Reserved! Your pickup code is in My pre-orders below.", reloadAll);
});

// ---------- My pre-orders ----------

async function loadPreOrders() {
  const data = await api("/api/my-pre-orders");
  preordersList.innerHTML = data.preOrders.map(preOrderCard).join("");
  document.getElementById("empty-preorders").classList.toggle("hidden", data.preOrders.length > 0);
}

function preOrderCard(order) {
  const reserved = order.status === "RESERVED";
  const code = reserved
    ? '<p class="muted">Pickup code (show at the stall)</p><span class="handover-code">' +
      escapeHtml(order.pickupCode) + "</span>"
    : "";

  const lines = order.items
    .map((i) => "<li>" + i.quantity + " × " + escapeHtml(i.name) + " (" + formatPrice(i.unitPrice) + ")</li>")
    .join("");

  const cancel = reserved
    ? '<div class="card-actions"><button type="button" class="secondary small" data-id="' +
      order.id + '">Cancel pre-order</button></div>'
    : "";

  return (
    '<article class="food-card"><div class="food-body">' +
    '<div class="food-head"><h3>Pre-order #' + order.id + "</h3>" + statusBadge(order.status) + "</div>" +
    code + "<ul>" + lines + "</ul>" +
    '<p class="food-price">' + formatPrice(order.totalAmount) + " BDT</p>" +
    '<p class="muted">Reserved ' + formatTime(order.createdAt) + "</p>" + cancel +
    "</div></article>"
  );
}

preordersList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-id]");
  if (!button) return;
  if (!confirm("Cancel this pre-order? The items go back on the menu.")) return;

  await runAction(button, () =>
    send("PATCH", "/api/pre-orders/" + button.dataset.id + "/cancel"),
    "Pre-order cancelled.", reloadAll);
});

async function reloadAll() {
  await loadMenu();
  await loadPreOrders();
}

startPage(null, async () => {
  await loadStalls();
  await loadPreOrders();
});
