const form = document.getElementById("settings-form");
const message = document.getElementById("message");
const panel = document.getElementById("settings-panel");
const notAdmin = document.getElementById("not-admin");
const saveButton = document.getElementById("save-btn");

const fieldNames = [
  "minFoodPrice",
  "maxFoodPrice",
  "weeklyPriceDropPercent",
  "likeNewFactor",
  "goodFactor",
  "fairFactor",
  "platformFeePercent",
  "lateFeePerDay",
  "tier1Meals",
  "tier1Discount",
  "tier2Meals",
  "tier2Discount",
  "tier3Meals",
  "tier3Discount",
  "sellerReportLimit",
  "buyerNoShowLimit",
  "buyerBlockDays",
  "paymentUnconfirmedDays",
  "lowTrustThreshold",
  "trustWeightRating",
  "trustWeightCompleted",
  "trustWeightUpheld",
  "trustWeightMissed",
];

const fields = {};
for (const name of fieldNames) {
  fields[name] = form.elements.namedItem(name);
}

// ---------- Helpers ----------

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

function fillForm(settings) {
  fields.minFoodPrice.value = settings.minFoodPrice;
  fields.maxFoodPrice.value = settings.maxFoodPrice;
  fields.weeklyPriceDropPercent.value = settings.weeklyPriceDropPercent;
  fields.likeNewFactor.value = settings.likeNewFactor;
  fields.goodFactor.value = settings.goodFactor;
  fields.fairFactor.value = settings.fairFactor;
  fields.platformFeePercent.value = settings.platformFeePercent ?? 5;
  fields.lateFeePerDay.value = settings.lateFeePerDay ?? 25;
  fields.sellerReportLimit.value = settings.sellerReportLimit ?? 3;
  fields.buyerNoShowLimit.value = settings.buyerNoShowLimit ?? 3;
  fields.buyerBlockDays.value = settings.buyerBlockDays ?? 7;
  fields.paymentUnconfirmedDays.value = settings.paymentUnconfirmedDays ?? 3;
  fields.lowTrustThreshold.value = settings.lowTrustThreshold ?? 62;
  fields.trustWeightRating.value = settings.trustWeightRating ?? 75;
  fields.trustWeightCompleted.value = settings.trustWeightCompleted ?? 1.5;
  fields.trustWeightUpheld.value = settings.trustWeightUpheld ?? 15;
  fields.trustWeightMissed.value = settings.trustWeightMissed ?? 10;

  const tiers = Array.isArray(settings.bulkDiscountTiers)
    ? settings.bulkDiscountTiers
    : [
        { minMeals: 10, discountPercent: 8 },
        { minMeals: 25, discountPercent: 14 },
        { minMeals: 50, discountPercent: 20 },
      ];

  const t1 = tiers[0] || { minMeals: 10, discountPercent: 8 };
  const t2 = tiers[1] || { minMeals: 25, discountPercent: 14 };
  const t3 = tiers[2] || { minMeals: 50, discountPercent: 20 };

  fields.tier1Meals.value = t1.minMeals;
  fields.tier1Discount.value = t1.discountPercent;
  fields.tier2Meals.value = t2.minMeals;
  fields.tier2Discount.value = t2.discountPercent;
  fields.tier3Meals.value = t3.minMeals;
  fields.tier3Discount.value = t3.discountPercent;
}

// ---------- Save ----------

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideMessage();
  saveButton.disabled = true;

  try {
    const bulkDiscountTiers = [
      {
        minMeals: Number(fields.tier1Meals.value),
        discountPercent: Number(fields.tier1Discount.value),
      },
      {
        minMeals: Number(fields.tier2Meals.value),
        discountPercent: Number(fields.tier2Discount.value),
      },
      {
        minMeals: Number(fields.tier3Meals.value),
        discountPercent: Number(fields.tier3Discount.value),
      },
    ];

    const data = await api("/api/admin/settings", {
      method: "PATCH",
      body: JSON.stringify({
        minFoodPrice: Number(fields.minFoodPrice.value),
        maxFoodPrice: Number(fields.maxFoodPrice.value),
        weeklyPriceDropPercent: Number(fields.weeklyPriceDropPercent.value),
        likeNewFactor: Number(fields.likeNewFactor.value),
        goodFactor: Number(fields.goodFactor.value),
        fairFactor: Number(fields.fairFactor.value),
        platformFeePercent: Number(fields.platformFeePercent.value),
        lateFeePerDay: Number(fields.lateFeePerDay.value),
        sellerReportLimit: Number(fields.sellerReportLimit.value),
        buyerNoShowLimit: Number(fields.buyerNoShowLimit.value),
        buyerBlockDays: Number(fields.buyerBlockDays.value),
        paymentUnconfirmedDays: Number(fields.paymentUnconfirmedDays.value),
        lowTrustThreshold: Number(fields.lowTrustThreshold.value),
        trustWeightRating: Number(fields.trustWeightRating.value),
        trustWeightCompleted: Number(fields.trustWeightCompleted.value),
        trustWeightUpheld: Number(fields.trustWeightUpheld.value),
        trustWeightMissed: Number(fields.trustWeightMissed.value),
        bulkDiscountTiers,
      }),
    });

    fillForm(data.settings);
    showMessage("Settings saved. New transactions will use these rules.", "success");
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
  } finally {
    saveButton.disabled = false;
  }
});

// ---------- Log out ----------

document.getElementById("logout-btn").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST" });
  } catch (_error) {
    // Even if the request fails, send the user to the login page.
  }
  location.href = "/login";
});

// ---------- Start ----------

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

    panel.classList.remove("hidden");
    const data = await api("/api/admin/settings");
    fillForm(data.settings);
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
  }
})();
