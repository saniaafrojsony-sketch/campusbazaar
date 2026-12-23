// Club representative: manage the menu and verify pickup codes.
const stallSelect = document.getElementById("stall-select");
const stallBody = document.getElementById("stall-body");
const menuList = document.getElementById("menu-list");
const preordersList = document.getElementById("preorders-list");

const stallUrl = () => "/api/stalls/" + stallSelect.value;

async function loadStalls(user) {
  // The admin may manage any approved stall; a rep sees their own.
  const data = await api(user.role === "ADMIN" ? "/api/stalls" : "/api/my-stalls");
  const stalls = data.stalls.filter((s) => !s.status || s.status === "ACTIVE");

  stallSelect.innerHTML = stalls
    .map((s) => '<option value="' + s.id + '">' + escapeHtml(s.clubName) + "</option>")
    .join("");

  document.getElementById("no-stalls").classList.toggle("hidden", stalls.length > 0);
  stallBody.classList.toggle("hidden", stalls.length === 0);

  if (stalls.length > 0) {
    await loadStall();
  }
}

async function loadStall() {
  const menu = await api(stallUrl() + "/menu/manage");
  menuList.innerHTML = menu.items.map(itemCard).join("");
  document.getElementById("empty-menu").classList.toggle("hidden", menu.items.length > 0);

  const publicMenu = await api(stallUrl() + "/menu");
  const settingForm = document.getElementById("setting-form");
  settingForm.elements.isOpen.value = publicMenu.preorderOpen ? "true" : "false";

  const preOrders = await api(stallUrl() + "/pre-orders");
  preordersList.innerHTML = preOrders.preOrders.map(preOrderCard).join("");
  document.getElementById("empty-preorders").classList.toggle("hidden", preOrders.preOrders.length > 0);
}

function itemCard(item) {
  return (
    '<article class="food-card"><div class="food-body" data-item="' + item.id + '">' +
    '<div class="food-head"><h3>' + escapeHtml(item.name) + "</h3>" +
    (item.isActive ? '<span class="badge badge-open">On menu</span>' : '<span class="badge badge-closed">Hidden</span>') +
    "</div>" +
    '<label class="muted">Price (BDT) <input class="price" type="number" min="0" step="0.5" value="' + item.price + '" /></label>' +
    '<label class="muted">Quantity left <input class="qty" type="number" min="0" step="1" value="' + item.quantityAvailable + '" /></label>' +
    '<div class="card-actions">' +
    '<button type="button" class="small" data-action="save">Save</button>' +
    '<button type="button" class="secondary small" data-action="toggle" data-active="' + item.isActive + '">' +
    (item.isActive ? "Hide" : "Show") + "</button></div>" +
    "</div></article>"
  );
}

function preOrderCard(order) {
  const lines = order.items
    .map((i) => "<li>" + i.quantity + " × " + escapeHtml(i.name) + "</li>")
    .join("");

  return (
    '<article class="food-card"><div class="food-body">' +
    '<div class="food-head"><h3>Code ' + escapeHtml(order.pickupCode) + "</h3>" +
    statusBadge(order.status) + "</div><ul>" + lines + "</ul>" +
    '<p class="food-price">' + formatPrice(order.totalAmount) + " BDT</p>" +
    '<p class="muted">' + formatTime(order.createdAt) + "</p></div></article>"
  );
}

stallSelect.addEventListener("change", () => loadStall().catch((e) => showMessage(e.message)));

// ---------- Add item ----------

document.getElementById("item-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;

  await runAction(form.querySelector("button"), async () => {
    await send("POST", stallUrl() + "/menu", {
      name: form.elements.name.value,
      price: form.elements.price.value,
      quantityAvailable: form.elements.quantityAvailable.value,
    });
    form.reset();
  }, "Item added.", loadStall);
});

// ---------- Save or hide an item ----------

menuList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const box = button.closest("[data-item]");
  const itemUrl = stallUrl() + "/menu/" + box.dataset.item;

  if (button.dataset.action === "save") {
    await runAction(button, () =>
      send("PATCH", itemUrl, {
        price: box.querySelector(".price").value,
        quantityAvailable: box.querySelector(".qty").value,
      }),
      "Item saved.", loadStall);
  }

  if (button.dataset.action === "toggle") {
    const makeActive = button.dataset.active !== "true";
    await runAction(button, () => send("PATCH", itemUrl, { isActive: makeActive }),
      makeActive ? "Item is back on the menu." : "Item hidden.", loadStall);
  }
});

// ---------- Pre-order settings ----------

document.getElementById("setting-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const closesAt = form.elements.closesAt.value
    ? new Date(form.elements.closesAt.value).toISOString()
    : null;

  await runAction(form.querySelector("button"), () =>
    send("PUT", stallUrl() + "/preorder-settings", {
      isOpen: form.elements.isOpen.value === "true",
      closesAt,
    }),
    "Pre-order settings saved.", loadStall);
});

// ---------- Verify a code ----------

document.getElementById("verify-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;

  await runAction(form.querySelector("button"), async () => {
    await send("POST", stallUrl() + "/pre-orders/verify", { code: form.elements.code.value.trim() });
    form.reset();
  }, "Code verified. Order marked as collected and added to the stall's sales.", loadStall);
});

startPage(null, loadStalls);
