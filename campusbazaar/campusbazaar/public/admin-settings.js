const form = document.getElementById("settings-form");
const message = document.getElementById("message");
const panel = document.getElementById("settings-panel");
const notAdmin = document.getElementById("not-admin");
const saveButton = document.getElementById("save-btn");

const fields = {
  minFoodPrice: form.elements.namedItem("minFoodPrice"),
  maxFoodPrice: form.elements.namedItem("maxFoodPrice"),
  weeklyPriceDropPercent: form.elements.namedItem("weeklyPriceDropPercent"),
  likeNewFactor: form.elements.namedItem("likeNewFactor"),
  goodFactor: form.elements.namedItem("goodFactor"),
  fairFactor: form.elements.namedItem("fairFactor"),
};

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
}

// ---------- Save ----------

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideMessage();
  saveButton.disabled = true;

  try {
    const data = await api("/api/admin/settings", {
      method: "PATCH",
      body: JSON.stringify({
        minFoodPrice: Number(fields.minFoodPrice.value),
        maxFoodPrice: Number(fields.maxFoodPrice.value),
        weeklyPriceDropPercent: Number(fields.weeklyPriceDropPercent.value),
        likeNewFactor: Number(fields.likeNewFactor.value),
        goodFactor: Number(fields.goodFactor.value),
        fairFactor: Number(fields.fairFactor.value),
      }),
    });

    fillForm(data.settings);
    showMessage("Settings saved.", "success");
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
  } catch (error) {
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
