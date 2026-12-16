const message = document.getElementById("message");
const swapForm = document.getElementById("swap-form");
const cyclesList = document.getElementById("cycles-list");
const postsList = document.getElementById("posts-list");

let currentUser = null;
let loadedCycles = [];

function showMessage(text, type = "error") {
  if (!message) return;
  message.textContent = text;
  message.className = "message" + (type === "success" ? " success" : "");
  message.style.display = "block";
  message.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

function formatTopUp(amount) {
  if (amount > 0) return `Pay ${amount} BDT top-up`;
  if (amount < 0) return `Receive ${Math.abs(amount)} BDT top-up`;
  return "Even trade (0 BDT top-up)";
}

window.openReceipt = function (cycleId) {
  const cycle = loadedCycles.find((c) => c.id === cycleId);
  if (!cycle) return;

  const myLeg = currentUser
    ? cycle.participants.find((p) => p.userId === currentUser.id)
    : cycle.participants[0];

  const receiptId = `SWAP-${cycle.id}-${myLeg ? myLeg.id : "ALL"}`;
  const completedDate = new Date(cycle.updatedAt || Date.now()).toLocaleString();

  const rowsHtml = cycle.participants
    .map(
      (p) => `
      <tr>
        <td style="padding:8px;border:1px solid #ddd;"><strong>${p.user.name}</strong></td>
        <td style="padding:8px;border:1px solid #ddd;">${p.givesItem} (${p.givesValue} BDT)</td>
        <td style="padding:8px;border:1px solid #ddd;">${p.receivesItem} (${p.receivesValue} BDT)</td>
        <td style="padding:8px;border:1px solid #ddd;">${formatTopUp(p.suggestedTopUp)}</td>
        <td style="padding:8px;border:1px solid #ddd;">${
          p.confirmedAt ? new Date(p.confirmedAt).toLocaleString() : "Confirmed"
        }</td>
      </tr>`
    )
    .join("");

  const win = window.open("", "_blank", "width=780,height=680");
  win.document.write(`
    <!doctype html>
    <html>
    <head>
      <title>CampusBazaar Swap Receipt — ${receiptId}</title>
      <style>
        body { font-family: system-ui, -apple-system, sans-serif; padding: 32px; color: #111; }
        .box { border: 1px solid #ccc; border-radius: 10px; padding: 24px; max-width: 700px; margin: auto; }
        .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #eee; padding-bottom: 12px; margin-bottom: 16px; }
        .badge { background: #dcfce7; color: #166534; padding: 4px 10px; border-radius: 999px; font-weight: 600; font-size: 12px; }
        .summary { background: #f8fafc; padding: 14px; border-radius: 8px; margin-bottom: 18px; }
        table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 10px; }
        th { background: #f1f5f9; text-align: left; padding: 8px; border: 1px solid #ddd; }
        .actions { margin-top: 20px; text-align: right; }
        button { background: #2563eb; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; cursor: pointer; font-weight: 600; }
        @media print { .actions { display: none; } }
      </style>
    </head>
    <body>
      <div class="box">
        <div class="header">
          <div>
            <h2 style="margin:0;">CampusBazaar — Official Swap Receipt</h2>
            <small style="color:#555;">Receipt ID: <strong>${receiptId}</strong> • Completed: ${completedDate}</small>
          </div>
          <span class="badge">COMPLETED (${cycle.cycleSize}-WAY)</span>
        </div>

        ${
          myLeg
            ? `<div class="summary">
                <h3 style="margin:0 0 8px 0;">Participant Summary: ${myLeg.user.name}</h3>
                <p style="margin:4px 0;"><strong>Item Handed Over:</strong> ${myLeg.givesItem} (Valued at ${myLeg.givesValue} BDT)</p>
                <p style="margin:4px 0;"><strong>Item Received:</strong> ${myLeg.receivesItem} (Valued at ${myLeg.receivesValue} BDT)</p>
                <p style="margin:4px 0;"><strong>Top-Up Settlement:</strong> ${formatTopUp(myLeg.suggestedTopUp)}</p>
                <p style="margin:4px 0;"><strong>Receipt Confirmed At:</strong> ${
                  myLeg.confirmedAt ? new Date(myLeg.confirmedAt).toLocaleString() : completedDate
                }</p>
              </div>`
            : ""
        }

        <h4 style="margin-bottom:6px;">Complete ${cycle.cycleSize}-Way Swap Chain Breakdown</h4>
        <table>
          <thead>
            <tr>
              <th>Participant</th>
              <th>Gave</th>
              <th>Received</th>
              <th>Top-Up</th>
              <th>Confirmed At</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        <div class="actions">
          <button onclick="window.print()">Print / Save PDF Receipt</button>
        </div>
      </div>
    </body>
    </html>
  `);
  win.document.close();
};

async function loadSwaps() {
  try {
    try {
      const me = await api("/api/me");
      currentUser = me.user || null;
    } catch {
      currentUser = null;
    }

    const { posts = [], cycles = [] } = await api("/api/faria/swaps");
    loadedCycles = cycles;

    cyclesList.innerHTML = cycles.length
      ? cycles
          .map((c) => {
            const myLeg = currentUser ? c.participants.find((p) => p.userId === currentUser.id) : null;
            const canConfirm = myLeg && !myLeg.confirmedReceipt && c.status !== "COMPLETED";
            const isCompleted = c.status === "COMPLETED";

            return `
              <article class="food-card">
                <div class="food-body">
                  <div class="food-head">
                    <h3>${c.cycleSize}-Way Swap Chain #${c.id}</h3>
                    <span class="badge ${isCompleted ? "badge-open" : "badge-sold-out"}">${c.status}</span>
                  </div>
                  <ul style="padding-left: 18px; margin: 6px 0;">
                    ${c.participants
                      .map((p) => {
                        const topUpNote = formatTopUp(p.suggestedTopUp);
                        return `<li style="margin-bottom: 6px; font-size: 13px;">
                          <strong>${p.user.name}</strong>: Gives <em>${p.givesItem}</em> (${p.givesValue} BDT) → Gets <em>${p.receivesItem}</em> (${p.receivesValue} BDT)<br>
                          <span class="muted">${topUpNote} • Receipt: ${p.confirmedReceipt ? "Confirmed ✓" : "Pending"}</span>
                        </li>`;
                      })
                      .join("")}
                  </ul>
                  <div class="card-actions">
                    ${
                      canConfirm
                        ? `<button type="button" class="small" onclick="confirmSwap(${c.id})">Confirm Item Receipt</button>`
                        : ""
                    }
                    ${
                      isCompleted
                        ? `<button type="button" class="small" onclick="openReceipt(${c.id})">View / Print Receipt</button>`
                        : ""
                    }
                  </div>
                </div>
              </article>`;
          })
          .join("")
      : `<p class="muted">No 2-way or 3-way swap cycles matched yet.</p>`;

    postsList.innerHTML = posts.length
      ? posts
          .map(
            (p) => `
          <article class="food-card">
            <div class="food-body">
              <div class="food-head">
                <h3>${p.user.name}</h3>
                <span class="badge ${p.status === "OPEN" ? "badge-open" : "badge-closed"}">${p.status}</span>
              </div>
              <p><strong>Has:</strong> ${p.haveTitle} (${p.haveValue} BDT)</p>
              <p><strong>Wants:</strong> ${p.wantTitle} (${p.wantValue} BDT)</p>
            </div>
          </article>`
          )
          .join("")
      : `<p class="muted">No swap requests posted yet.</p>`;
  } catch (err) {
    showMessage(err.message);
  }
}

window.confirmSwap = async function (cycleId) {
  try {
    const res = await api(`/api/faria/swaps/cycles/${cycleId}/confirm`, { method: "PATCH" });
    showMessage(
      res.cycleCompleted
        ? "All participants confirmed! Swap cycle is now COMPLETED and receipts are ready."
        : "Your receipt is confirmed. Waiting for other participants.",
      "success"
    );
    await loadSwaps();
    if (res.cycleCompleted) {
      openReceipt(cycleId);
    }
  } catch (err) {
    showMessage(err.message);
  }
};

function getField(form, fd, key) {
  const fromFd = fd.get(key);
  if (fromFd !== null && String(fromFd).trim() !== "") return String(fromFd).trim();
  const byId = form.querySelector(`#${key}`);
  return byId ? String(byId.value || "").trim() : "";
}

swapForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(swapForm);
  const haveTitle = getField(swapForm, fd, "haveTitle");
  const wantTitle = getField(swapForm, fd, "wantTitle");
  const haveValue = Number(getField(swapForm, fd, "haveValue"));
  const wantValueRaw = getField(swapForm, fd, "wantValue");
  const wantValue = wantValueRaw ? Number(wantValueRaw) : haveValue;

  try {
    const res = await api("/api/faria/swaps", {
      method: "POST",
      body: JSON.stringify({
        haveTitle,
        haveValue,
        wantTitle,
        wantValue,
      }),
    });
    swapForm.reset();
    showMessage(
      res.newCyclesFound > 0
        ? `Swap posted and matched into ${res.newCyclesFound} swap chain(s)!`
        : "Swap request posted! Added to All Swaps below.",
      "success"
    );
    await loadSwaps();
  } catch (err) {
    showMessage(err.message);
  }
});

loadSwaps();