(() => {
  const message = document.getElementById("message");
  const leaderboardBody = document.getElementById("leaderboard-body");
  const summaryCards = document.getElementById("summary-cards");
  const stallSelect = document.getElementById("stall-select");
  const saleForm = document.getElementById("sale-form");
  const stallForm = document.getElementById("stall-form");
  const payoutPanel = document.getElementById("payout-panel");
  const payoutTitle = document.getElementById("payout-title");
  const payoutDetails = document.getElementById("payout-details");

  let currentPayoutReport = null;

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
    if (res.status === 401) {
      location.href = "/login";
      throw new Error("Please log in first.");
    }
    if (!res.ok) throw new Error(data.error || "Request failed.");
    return data;
  }

  function money(val) {
    return Number(val || 0).toLocaleString(undefined, { maximumFractionDigits: 2 }) + " BDT";
  }

  window.downloadPayoutReceipt = function () {
    if (!currentPayoutReport) {
      showMessage("Open a stall's Payout Report first before downloading the receipt.");
      return;
    }

    const r = currentPayoutReport;
    const receiptId = `PAYOUT-${r.stallCode}-${r.stallId || Date.now()}`;
    const issuedAt = new Date().toLocaleString();
    const items = r.itemizedSales || [];
    const totalUnits =
      r.totalUnitsSold ?? items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);

    const salesRowsHtml = items.length
      ? items
          .map(
            (i, idx) => `
            <tr>
              <td style="padding:8px;border:1px solid #ddd;">${idx + 1}</td>
              <td style="padding:8px;border:1px solid #ddd;">${i.itemName}</td>
              <td style="padding:8px;border:1px solid #ddd;">${i.quantity}</td>
              <td style="padding:8px;border:1px solid #ddd;">${money(i.unitPrice)}</td>
              <td style="padding:8px;border:1px solid #ddd;"><strong>${money(i.totalAmount)}</strong></td>
              <td style="padding:8px;border:1px solid #ddd;">${
                i.recordedAt ? new Date(i.recordedAt).toLocaleString() : "-"
              }</td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="6" style="padding:10px;border:1px solid #ddd;text-align:center;color:#666;">No transactions recorded yet.</td></tr>`;

    const win = window.open("", "_blank", "width=850,height=740");
    if (!win) {
      showMessage("Popup blocked — allow popups in your browser to download/print the receipt.");
      return;
    }

    win.document.write(`
      <!doctype html>
      <html>
      <head>
        <title>CampusBazaar Stall Payout Receipt — ${receiptId}</title>
        <style>
          body { font-family: system-ui, -apple-system, sans-serif; padding: 32px; color: #111; }
          .receipt-box { border: 1px solid #cbd5e1; border-radius: 10px; padding: 26px; max-width: 780px; margin: auto; }
          .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 18px; }
          .badge { background: #dcfce7; color: #166534; padding: 5px 12px; border-radius: 999px; font-weight: 700; font-size: 12px; }
          .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 24px; background: #f8fafc; padding: 14px; border-radius: 8px; border: 1px solid #e2e8f0; margin-bottom: 18px; font-size: 13px; }
          .financial-box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px 18px; margin-bottom: 20px; background: #fff; }
          .fin-row { display: flex; justify-content: space-between; padding: 6px 0; font-size: 14px; }
          .fin-total { border-top: 2px solid #0f172a; margin-top: 8px; padding-top: 10px; font-size: 16px; font-weight: 700; color: #0f172a; }
          table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-top: 8px; }
          th { background: #f1f5f9; text-align: left; padding: 8px; border: 1px solid #ddd; }
          .actions { margin-top: 22px; display: flex; justify-content: flex-end; gap: 10px; }
          button { background: #2563eb; color: #fff; border: none; padding: 9px 18px; border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 13px; }
          @media print { .actions { display: none; } body { padding: 0; } .receipt-box { border: none; } }
        </style>
      </head>
      <body>
        <div class="receipt-box">
          <div class="header">
            <div>
              <h2 style="margin:0;">CampusBazaar — Official Stall Payout Receipt</h2>
              <p style="margin:4px 0 0 0;color:#475569;font-size:13px;">
                Receipt ID: <strong>${receiptId}</strong> • Issued: ${issuedAt}
              </p>
            </div>
            <span class="badge">${r.status || "VERIFIED PAYOUT"}</span>
          </div>

          <div class="meta-grid">
            <div><strong>Fair Event:</strong> ${r.fairName}</div>
            <div><strong>Stall Code:</strong> ${r.stallCode}</div>
            <div><strong>Club / Organization:</strong> ${r.clubName}</div>
            <div><strong>Club Representative:</strong> ${r.representative?.name || "N/A"} (${r.representative?.email || "N/A"})</div>
            <div><strong>Total Transactions:</strong> ${items.length}</div>
            <div><strong>Total Units Sold:</strong> ${totalUnits}</div>
          </div>

          <div class="financial-box">
            <h4 style="margin:0 0 8px 0;">Payout Settlement Breakdown</h4>
            <div class="fin-row">
              <span>Gross Stall Sales Revenue</span>
              <span>${money(r.grossSales)}</span>
            </div>
            <div class="fin-row" style="color:#b91c1c;">
              <span>Platform Fee Deduction (${r.platformFeePercent}%)</span>
              <span>- ${money(r.platformFee)}</span>
            </div>
            <div class="fin-row fin-total">
              <span>Net Club Payout Payable</span>
              <span>${money(r.netAmount)}</span>
            </div>
          </div>

          <h4 style="margin:0 0 6px 0;">Itemized Stall Sales Ledger</h4>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Item Name</th>
                <th>Qty</th>
                <th>Unit Price</th>
                <th>Line Total</th>
                <th>Recorded At</th>
              </tr>
            </thead>
            <tbody>${salesRowsHtml}</tbody>
          </table>

          <div class="actions">
            <button onclick="window.print()">Download / Print PDF Receipt</button>
          </div>
        </div>
      </body>
      </html>
    `);
    win.document.close();
  };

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
      currentPayoutReport = { ...report, stallId };
      payoutPanel.classList.remove("hidden");
      payoutTitle.textContent = `Payout Report — ${report.clubName} (${report.stallCode})`;
      payoutDetails.innerHTML = `
        <p><strong>Fair:</strong> ${report.fairName} | <strong>Representative:</strong> ${report.representative.name} (${report.representative.email})</p>
        <p><strong>Gross Sales:</strong> ${money(report.grossSales)} | <strong>Platform Fee (${report.platformFeePercent}%):</strong> ${money(report.platformFee)} | <strong>Net Payable:</strong> ${money(report.netAmount)}</p>
        <ul>
          ${report.itemizedSales.map((i) => `<li>${i.quantity}x ${i.itemName} @ ${money(i.unitPrice)} = <strong>${money(i.totalAmount)}</strong></li>`).join("") || "<li>No transactions recorded yet.</li>"}
        </ul>
        <div class="card-actions" style="margin-top: 12px;">
          <button type="button" class="small" onclick="downloadPayoutReceipt()">Download Receipt</button>
        </div>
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
})();