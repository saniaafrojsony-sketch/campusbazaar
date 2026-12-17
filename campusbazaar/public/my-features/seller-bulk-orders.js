// Seller: accept or decline group / bulk orders.
const list = document.getElementById("orders-list");
const empty = document.getElementById("empty");
const filter = document.getElementById("status-filter");

async function loadOrders() {
  const query = filter.value ? "?status=" + filter.value : "";
  const data = await api("/api/seller/bulk-orders" + query);

  list.innerHTML = data.orders.map(cardHtml).join("");
  empty.classList.toggle("hidden", data.orders.length > 0);
}

function cardHtml(order) {
  const discount =
    order.discountPercent > 0
      ? '<p class="muted">Group discount ' + order.discountPercent + "% (-" +
        formatPrice(order.discountAmount) + " BDT)</p>"
      : "";

  const actions =
    order.status === "PENDING"
      ? '<div class="card-actions">' +
        '<button type="button" data-action="accept" data-id="' + order.id + '">Accept</button>' +
        '<button type="button" class="secondary" data-action="decline" data-id="' + order.id + '">Decline</button>' +
        "</div>"
      : "";

  const declined = order.declineReason
    ? '<p class="muted">Reason: ' + escapeHtml(order.declineReason) + "</p>"
    : "";

  return (
    '<article class="food-card"><div class="food-body">' +
    '<div class="food-head"><h3>' + escapeHtml(order.groupName || "Group #" + order.groupId) +
    "</h3>" + statusBadge(order.status) + "</div>" +
    '<p><strong>' + order.quantity + " × " + escapeHtml(order.itemName) + "</strong></p>" +
    '<p class="food-price">' + formatPrice(order.totalAmount) + " BDT</p>" +
    '<p class="muted">Subtotal ' + formatPrice(order.subtotal) + " BDT</p>" +
    discount + declined +
    '<p class="muted">Pickup: ' + formatTime(order.pickupStart) + " – " + formatTime(order.pickupEnd) + "</p>" +
    actions + "</div></article>"
  );
}

filter.addEventListener("change", () => loadOrders().catch((e) => showMessage(e.message)));

list.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const id = button.dataset.id;

  if (button.dataset.action === "accept") {
    await runAction(button, () =>
      send("PATCH", "/api/seller/bulk-orders/" + id + "/accept"),
      "Order accepted. The group now has one handover code.", loadOrders);
  }

  if (button.dataset.action === "decline") {
    const reason = prompt("Why are you declining? (the group will see this)", "Not enough capacity");
    if (reason === null) return;
    await runAction(button, () =>
      send("PATCH", "/api/seller/bulk-orders/" + id + "/decline", { reason }),
      "Order declined.", loadOrders);
  }
});

startPage(["SELLER"], loadOrders);
