const message = document.getElementById("message");
const leaderboardBody = document.getElementById("leaderboard-body");
const summaryCards = document.getElementById("summary-cards");
const stallSelect = document.getElementById("stall-select");
const saleForm = document.getElementById("sale-form");
const stallForm = document.getElementById("stall-form");
const payoutPanel = document.getElementById("payout-panel");
const payoutTitle = document.getElementById("payout-title");
const payoutDetails = document.getElementById("payout-details");

function showMessage(text, type = "error") {
  message.textContent = text;
  message.className = "message" + (type === "success" ? " success" : "");
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
 feature/disputes-autoblock-Faria

  if (res.status === 401) {
    location.href = "/login";
    throw new Error("Please log in first.");
  }
 main
  if (!res.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function money(val) {
  return Number(val || 0).toLocaleString(undefined, { maximumFractionDigits: 2 }) + " BDT";
}

async function loadLeaderboard() {
  try {
    const { leaderboard, summary } = await api("/api/fairs/leaderboard");

    summaryCards.innerHTML = `
      <div class="stat-card"><strong>${summary.totalStalls}</strong><span>Active Stalls</span></div>
      <div class="stat-card"><strong>${money(summary.totalGrossRevenue)}</strong><span>Gross Fair Sales</span></div>
      <div class="stat-card"><strong>${money(summary.totalPlatformFees)}</strong><span>Platform Fee (${summary.feePercent}%)</span></div>
      <div class="stat-card"><strong>${money(summary.totalNetPayouts)}</strong><span>Net Club Payouts</span></div>
    `;

    stallSelect.innerHTML = leaderboard.length
      ? leaderboard.map((s) => `<option value="${s.stallId}">${s.stallCode} — ${s.clubName}</option>`).join("")
      : `<option value="">No stalls registered yet</option>`;

    leaderboardBody.innerHTML = leaderboard.length
      ? leaderboard
          .map(
            (row) => `
          <tr style="border-bottom: 1px solid var(--line);">
            <td style="padding: 10px; font-weight: 700;">#${row.rank}</td>
            <td style="padding: 10px;">${row.stallCode}</td>
            <td style="padding: 10px;">${row.clubName}<br><span class="muted" style="font-size:12px;">Rep: ${row.representative}</span></td>
            <td style="padding: 10px;">${row.totalUnitsSold}</td>
            <td style="padding: 10px;">${money(row.grossSales)}</td>
            <td style="padding: 10px; color: var(--danger);">-${money(row.platformFee)}</td>
            <td style="padding: 10px; font-weight: 700; color: var(--success);">${money(row.netPayout)}</td>
            <td style="padding: 10px;">
              <button type="button" class="small secondary" onclick="viewPayoutReport(${row.stallId})">Payout Report</button>
            </td>
          </tr>`
          )
          .join("")
      : `<tr><td colspan="8" style="padding: 14px;" class="muted">No stalls registered yet. Add one below.</td></tr>`;
  } catch (err) {
    showMessage(err.message);
  }
}

window.viewPayoutReport = async function (stallId) {
  try {
    const { report } = await api(`/api/fairs/stalls/${stallId}/payout-report`);
    payoutPanel.classList.remove("hidden");
    payoutTitle.textContent = `Payout Report — ${report.clubName} (${report.stallCode})`;
    payoutDetails.innerHTML = `
      <p><strong>Fair:</strong> ${report.fairName} | <strong>Representative:</strong> ${report.representative.name} (${report.representative.email})</p>
      <p><strong>Gross Sales:</strong> ${money(report.grossSales)} | <strong>Platform Fee (${report.platformFeePercent}%):</strong> ${money(report.platformFee)} | <strong>Net Payable:</strong> ${money(report.netAmount)}</p>
      <ul>
        ${report.itemizedSales.map((i) => `<li>${i.quantity}x ${i.itemName} @ ${money(i.unitPrice)} = <strong>${money(i.totalAmount)}</strong></li>`).join("") || "<li>No transactions recorded yet.</li>"}
      </ul>
    `;
    payoutPanel.scrollIntoView({ behavior: "smooth" });
  } catch (err) {
    showMessage(err.message);
  }
};

saleForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(saleForm);
  const stallId = fd.get("stallId");
  try {
    await api(`/api/fairs/stalls/${stallId}/sales`, {
      method: "POST",
      body: JSON.stringify({
        itemName: fd.get("itemName"),
        quantity: Number(fd.get("quantity")),
        unitPrice: Number(fd.get("unitPrice")),
      }),
    });
    saleForm.reset();
    showMessage("Sale recorded and leaderboard updated.", "success");
    await loadLeaderboard();
  } catch (err) {
    showMessage(err.message);
  }
});

stallForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(stallForm);
  try {
    await api("/api/fairs/stalls", {
      method: "POST",
      body: JSON.stringify({
        fairName: fd.get("fairName"),
        clubName: fd.get("clubName"),
        stallCode: fd.get("stallCode"),
      }),
    });
    stallForm.reset();
    showMessage("Stall added to fair.", "success");
    await loadLeaderboard();
  } catch (err) {
    showMessage(err.message);
  }
});

loadLeaderboard();
setInterval(loadLeaderboard, 15000);