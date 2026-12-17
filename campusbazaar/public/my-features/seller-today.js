// Seller: today's orders (single + group), verify codes, mark no-shows.
const list = document.getElementById("orders-list");
const empty = document.getElementById("empty");

async function loadOrders() {
  const data = await api("/api/seller/todays-orders");
  list.innerHTML = data.orders.map(cardHtml).join("");
  empty.classList.toggle("hidden", data.orders.length > 0);
}

function cardHtml(order) {
  const kind = order.kind === "BULK" ? "Group order" : "Single order";

  const verifyForm = order.canVerify
    ? '<form class="inline-form" data-verify-url="' + order.verifyUrl + '">' +
      '<label>Customer code<input name="code" type="text" inputmode="numeric" maxlength="6" ' +
      'pattern="[0-9]{6}" placeholder="6 digits" required /></label>' +
      '<button type="submit">Verify &amp; complete</button></form>'
    : "";

  const noShow = order.canMarkNoShow
    ? '<div class="card-actions"><button type="button" class="secondary small" data-no-show-url="' +
      order.noShowUrl + '">Mark as no-show</button></div>'
    : "";

  const waitNote =
    order.canVerify && !order.canMarkNoShow
      ? '<p class="muted">No-show can be marked after the pickup window ends.</p>'
      : "";

  return (
    '<article class="food-card"><div class="food-body">' +
    '<div class="food-head"><h3>' + order.quantity + " × " + escapeHtml(order.itemName) + "</h3>" +
    statusBadge(order.status) + "</div>" +
    '<p><span class="tag">' + kind + "</span></p>" +
    "<p><strong>" + escapeHtml(order.customer) + "</strong></p>" +
    '<p class="food-price">' + formatPrice(order.totalAmount) + " BDT</p>" +
    '<p class="muted">Pickup: ' + formatTime(order.pickupStart) + " – " + formatTime(order.pickupEnd) + "</p>" +
    (order.pickupPoint ? '<p class="muted">Where: ' + escapeHtml(order.pickupPoint) + "</p>" : "") +
    (order.consumeWithinNotice ? '<p class="notice">' + escapeHtml(order.consumeWithinNotice) + "</p>" : "") +
    verifyForm + noShow + waitNote +
    "</div></article>"
  );
}

list.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;

  await runAction(form.querySelector("button"), () =>
    send("PATCH", form.dataset.verifyUrl, { code: form.elements.code.value.trim() }),
    "Code correct. Order completed.", loadOrders);
});

list.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-no-show-url]");
  if (!button) return;
  if (!confirm("Mark this order as a no-show? The stock is not returned.")) return;

  await runAction(button, () => send("PATCH", button.dataset.noShowUrl),
    "Marked as no-show.", loadOrders);
});

document.getElementById("refresh-btn").addEventListener("click", () => {
  runAction(null, async () => {}, null, loadOrders);
});

startPage(["SELLER"], loadOrders);
