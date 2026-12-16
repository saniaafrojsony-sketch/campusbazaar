const form = document.getElementById("settings-form");
const message = document.getElementById("message");
const panel = document.getElementById("settings-panel");
const trustPanel = document.getElementById("trust-panel");
const notAdmin = document.getElementById("not-admin");
const saveButton = document.getElementById("save-btn");
const trustSellers = document.getElementById("trust-sellers");
const trustAlerts = document.getElementById("trust-alerts");
const noTrustAlerts = document.getElementById("no-trust-alerts");

const fields = {
  minFoodPrice: form.elements.namedItem("minFoodPrice"),
  maxFoodPrice: form.elements.namedItem("maxFoodPrice"),
  weeklyPriceDropPercent: form.elements.namedItem("weeklyPriceDropPercent"),
  likeNewFactor: form.elements.namedItem("likeNewFactor"),
  goodFactor: form.elements.namedItem("goodFactor"),
  fairFactor: form.elements.namedItem("fairFactor"),
  trustWeightRating: form.elements.namedItem("trustWeightRating"),
  trustWeightCompleted: form.elements.namedItem("trustWeightCompleted"),
  trustWeightReports: form.elements.namedItem("trustWeightReports"),
  trustWeightMissed: form.elements.namedItem("trustWeightMissed"),
  trustCompletedTarget: form.elements.namedItem("trustCompletedTarget"),
  trustAlertThreshold: form.elements.namedItem("trustAlertThreshold"),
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

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatDate(value) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function fillForm(settings) {
  fields.minFoodPrice.value = settings.minFoodPrice;
  fields.maxFoodPrice.value = settings.maxFoodPrice;
  fields.weeklyPriceDropPercent.value = settings.weeklyPriceDropPercent;
  fields.likeNewFactor.value = settings.likeNewFactor;
  fields.goodFactor.value = settings.goodFactor;
  fields.fairFactor.value = settings.fairFactor;
  fields.trustWeightRating.value = settings.trustWeightRating;
  fields.trustWeightCompleted.value = settings.trustWeightCompleted;
  fields.trustWeightReports.value = settings.trustWeightReports;
  fields.trustWeightMissed.value = settings.trustWeightMissed;
  fields.trustCompletedTarget.value = settings.trustCompletedTarget;
  fields.trustAlertThreshold.value = settings.trustAlertThreshold;
}

async function loadTrust() {
  try {
    const data = await api("/api/admin/trust");

    trustSellers.innerHTML = data.sellers.length
      ? '<div class="table-wrap"><table class="data-table">' +
        "<thead><tr><th>Seller</th><th>Average rating</th><th>Completed</th>" +
        "<th>Upheld reports</th><th>Missed pickups</th><th>Trust score</th>" +
        "<th>Status</th></tr></thead><tbody>" +
        data.sellers
          .map(
            (seller) =>
              "<tr>" +
              "<td>" +
              escapeHtml(seller.name) +
              '<br><span class="muted">' +
              escapeHtml(seller.email) +
              "</span></td>" +
              "<td>" +
              (seller.ratingCount > 0
                ? Number(seller.averageRating).toFixed(1) +
                  " / 5 (" +
                  seller.ratingCount +
                  ")"
                : "No ratings yet") +
              "</td>" +
              "<td>" +
              seller.completedOrders +
              "</td><td>" +
              seller.upheldReports +
              "</td><td>" +
              seller.missedPickups +
              "</td><td><strong>" +
              Number(seller.trustScore).toFixed(1) +
              "</strong> / 100</td><td>" +
              (seller.isSuspended
                ? '<span class="badge badge-sold-out">Suspended</span> '
                : "") +
              (seller.belowThreshold
                ? '<span class="badge badge-sold-out">Below ' +
                  seller.threshold +
                  "</span>"
                : '<span class="badge badge-open">OK</span>') +
              "</td></tr>",
          )
          .join("") +
        "</tbody></table></div>"
      : '<p class="muted">No seller accounts yet.</p>';

    noTrustAlerts.classList.toggle("hidden", data.alerts.length > 0);
    trustAlerts.innerHTML = data.alerts
      .map(
        (alert) =>
          '<div class="log-item"><strong>' +
          escapeHtml(alert.subject) +
          '</strong> <span class="muted">' +
          formatDate(alert.sentAt) +
          '</span><p class="muted log-body">' +
          escapeHtml(alert.body) +
          "</p></div>",
      )
      .join("");
  } catch (error) {
    trustSellers.innerHTML =
      '<p class="muted">' + escapeHtml(error.message) + "</p>";
  }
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
        trustWeightRating: Number(fields.trustWeightRating.value),
        trustWeightCompleted: Number(fields.trustWeightCompleted.value),
        trustWeightReports: Number(fields.trustWeightReports.value),
        trustWeightMissed: Number(fields.trustWeightMissed.value),
        trustCompletedTarget: Number(fields.trustCompletedTarget.value),
        trustAlertThreshold: Number(fields.trustAlertThreshold.value),
      }),
    });

    fillForm(data.settings);
    showMessage("Settings saved.", "success");
    await loadTrust();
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
    trustPanel.classList.remove("hidden");
    const data = await api("/api/admin/settings");
    fillForm(data.settings);
    await loadTrust();
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
  }
})();
