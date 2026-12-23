// Admin: minimum meals and discount tiers for bulk orders.
const form = document.getElementById("rules-form");
const tiersBox = document.getElementById("tiers");

function tierRow(tier) {
  const row = document.createElement("div");
  row.className = "row-item";
  row.innerHTML =
    '<label>From (meals) <input class="tier-qty" type="number" min="1" step="1" required value="' +
    (tier ? tier.minQuantity : "") + '" /></label>' +
    '<label>Discount (%) <input class="tier-pct" type="number" min="0" max="100" step="0.5" required value="' +
    (tier ? tier.discountPercent : "") + '" /></label>' +
    '<button type="button" class="secondary small" data-action="remove-tier">Remove</button>';
  return row;
}

async function loadRules() {
  const rules = await api("/api/bulk-rules");
  form.elements.minMeals.value = rules.minMeals;
  tiersBox.innerHTML = "";
  rules.tiers.forEach((tier) => tiersBox.appendChild(tierRow(tier)));
}

document.getElementById("add-tier").addEventListener("click", () => {
  tiersBox.appendChild(tierRow(null));
});

tiersBox.addEventListener("click", (event) => {
  if (event.target.dataset.action === "remove-tier") {
    event.target.closest(".row-item").remove();
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const tiers = [...tiersBox.querySelectorAll(".row-item")].map((row) => ({
    minQuantity: Number(row.querySelector(".tier-qty").value),
    discountPercent: Number(row.querySelector(".tier-pct").value),
  }));

  await runAction(form.querySelector('button[type="submit"]'), () =>
    send("PUT", "/api/admin/bulk-rules", {
      minMeals: Number(form.elements.minMeals.value),
      tiers,
    }),
    "Rules saved.", loadRules);
});

startPage(["ADMIN"], loadRules);
