// Group & bulk orders page (students / club leaders).
const groupsList = document.getElementById("groups-list");
const emptyGroups = document.getElementById("empty-groups");
const rulesText = document.getElementById("rules-text");

let me = null;
let foods = [];

// ---------- Load everything ----------

async function loadAll() {
  const rules = await api("/api/bulk-rules");
  const tierText = rules.tiers.length
    ? rules.tiers.map((t) => t.minQuantity + "+ meals: " + t.discountPercent + "% off").join(" | ")
    : "No discount tiers set yet";
  rulesText.textContent =
    "Minimum " + rules.minMeals + " meals per bulk order. " + tierText + ".";

  const foodData = await api("/api/foods");
  foods = foodData.foods || [];

  const groupData = await api("/api/groups");
  const cards = [];

  for (const group of groupData.groups) {
    const orderData = await api("/api/groups/" + group.id + "/bulk-orders");
    cards.push(groupHtml(group, orderData.orders));
  }

  groupsList.innerHTML = cards.join("");
  emptyGroups.classList.toggle("hidden", groupData.groups.length > 0);
}

// ---------- HTML pieces ----------

function memberRow(group, member) {
  const isLeader = group.leaderId === me.id;
  const removeButton =
    isLeader && !member.isLeader
      ? ' <button type="button" class="secondary small" data-action="remove-member" data-group="' +
        group.id + '" data-user="' + member.id + '">Remove</button>'
      : "";

  return (
    '<div class="row-item"><span>' + escapeHtml(member.name) +
    ' <span class="muted">' + escapeHtml(member.email) + "</span>" +
    (member.isLeader ? ' <span class="tag">Leader</span>' : "") +
    "</span><span>" + removeButton + "</span></div>"
  );
}

function orderCard(order, isLeader) {
  const code =
    order.handoverCode
      ? '<p class="muted">Group handover code (show this to the seller)</p>' +
        '<span class="handover-code">' + escapeHtml(order.handoverCode) + "</span>"
      : "";

  const discount =
    order.discountPercent > 0
      ? '<p class="muted">Discount ' + order.discountPercent + "% (-" +
        formatPrice(order.discountAmount) + " BDT)</p>"
      : "";

  const declined = order.declineReason
    ? '<p class="muted">Reason: ' + escapeHtml(order.declineReason) + "</p>"
    : "";

  const canCancel =
    isLeader &&
    (order.status === "PENDING" ||
      (order.status === "ACCEPTED" && new Date(order.pickupStart) > new Date()));

  const cancelButton = canCancel
    ? '<div class="card-actions"><button type="button" class="secondary small" data-action="cancel-order" data-id="' +
      order.id + '">Cancel order</button></div>'
    : "";

  const notice = order.consumeWithinHours
    ? '<p class="notice">Consume within ' + order.consumeWithinHours + " hours of pickup.</p>"
    : "";

  return (
    '<article class="food-card"><div class="food-body">' +
    '<div class="food-head"><h3>' + order.quantity + " × " + escapeHtml(order.itemName) +
    "</h3>" + statusBadge(order.status) + "</div>" +
    code +
    '<p class="food-price">' + formatPrice(order.totalAmount) + " BDT</p>" +
    '<p class="muted">Subtotal ' + formatPrice(order.subtotal) + " BDT</p>" +
    discount + declined +
    '<p class="muted">Pickup: ' + formatTime(order.pickupStart) + " – " + formatTime(order.pickupEnd) + "</p>" +
    notice + cancelButton +
    "</div></article>"
  );
}

function groupHtml(group, orders) {
  const isLeader = group.leaderId === me.id;

  const addMemberForm = isLeader
    ? '<form class="inline-form" data-form="add-member" data-group="' + group.id + '">' +
      '<label>Add member by email<input name="email" type="email" placeholder="friend@university.edu" required /></label>' +
      '<button type="submit" class="secondary">Add</button></form>'
    : "";

  const foodOptions = foods
    .map((food) =>
      '<option value="' + food.id + '">' + escapeHtml(food.name) + " – " +
      formatPrice(food.price) + " BDT (" + food.quantityLeft + " left)</option>"
    )
    .join("");

  const orderForm = isLeader
    ? '<h3 class="sub-title">Place a bulk order</h3>' +
      (foods.length
        ? '<form class="inline-form" data-form="place-order" data-group="' + group.id + '">' +
          '<label>Food<select name="foodListingId">' + foodOptions + "</select></label>" +
          '<label>Meals<input name="quantity" type="number" min="1" step="1" value="20" required /></label>' +
          '<button type="submit">Place bulk order</button></form>'
        : '<p class="muted">No open food listings right now.</p>')
    : '<p class="muted">Only the group leader can place the bulk order.</p>';

  return (
    '<section class="panel">' +
    "<h2>" + escapeHtml(group.name) + ' <span class="tag">' +
    group.type.replace("_", " ").toLowerCase() + "</span></h2>" +
    '<div class="row-list">' + group.members.map((m) => memberRow(group, m)).join("") + "</div>" +
    addMemberForm + orderForm +
    '<h3 class="sub-title">Group orders</h3>' +
    (orders.length
      ? '<div class="listing-grid">' + orders.map((o) => orderCard(o, isLeader)).join("") + "</div>"
      : '<p class="muted">No orders yet.</p>') +
    "</section>"
  );
}

// ---------- Create group ----------

document.getElementById("create-group-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const body = { name: form.elements.name.value, type: form.elements.type.value };

  await runAction(form.querySelector("button"), async () => {
    await send("POST", "/api/groups", body);
    form.reset();
  }, "Group created. Add your members below.", loadAll);
});

// ---------- Forms inside group cards ----------

groupsList.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const groupId = form.dataset.group;
  const button = form.querySelector("button");

  if (form.dataset.form === "add-member") {
    await runAction(button, () =>
      send("POST", "/api/groups/" + groupId + "/members", { email: form.elements.email.value }),
      "Member added.", loadAll);
  }

  if (form.dataset.form === "place-order") {
    await runAction(button, () =>
      send("POST", "/api/groups/" + groupId + "/bulk-orders", {
        foodListingId: Number(form.elements.foodListingId.value),
        quantity: Number(form.elements.quantity.value),
      }),
      "Bulk order sent. The seller will accept or decline it.", loadAll);
  }
});

// ---------- Buttons inside group cards ----------

groupsList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  if (button.dataset.action === "remove-member") {
    await runAction(button, () =>
      api("/api/groups/" + button.dataset.group + "/members/" + button.dataset.user, { method: "DELETE" }),
      "Member removed.", loadAll);
  }

  if (button.dataset.action === "cancel-order") {
    if (!confirm("Cancel this bulk order?")) return;
    await runAction(button, () =>
      send("PATCH", "/api/bulk-orders/" + button.dataset.id + "/cancel"),
      "Order cancelled.", loadAll);
  }
});

// ---------- Start ----------

startPage(null, async (user) => {
  me = user;
  await loadAll();
});
