const message = document.getElementById("message");
const swapForm = document.getElementById("swap-form");
const cyclesList = document.getElementById("cycles-list");
const postsList = document.getElementById("posts-list");

let currentUser = null;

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
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

async function loadSwaps() {
  try {
    const me = await api("/api/me");
    currentUser = me.user;
    const { posts, cycles } = await api("/api/faria/swaps");

    cyclesList.innerHTML = cycles.length
      ? cycles
          .map((c) => {
            const myLeg = currentUser ? c.participants.find((p) => p.userId === currentUser.id) : null;
            const canConfirm = myLeg && !myLeg.confirmedReceipt && c.status !== "COMPLETED";

            return `
              <article class="food-card">
                <div class="food-body">
                  <div class="food-head">
                    <h3>${c.cycleSize}-Way Swap Chain #${c.id}</h3>
                    <span class="badge ${c.status === "COMPLETED" ? "badge-open" : "badge-sold-out"}">${c.status}</span>
                  </div>
                  <ul style="padding-left: 18px; margin: 6px 0;">
                    ${c.participants
                      .map((p) => {
                        const topUpNote =
                          p.suggestedTopUp > 0
                            ? `Pays ${p.suggestedTopUp} BDT top-up`
                            : p.suggestedTopUp < 0
                            ? `Receives ${Math.abs(p.suggestedTopUp)} BDT top-up`
                            : "Even trade (0 BDT top-up)";
                        return `<li style="margin-bottom: 6px; font-size: 13px;">
                          <strong>${p.user.name}</strong>: Gives <em>${p.givesItem}</em> (${p.givesValue} BDT) → Gets <em>${p.receivesItem}</em> (${p.receivesValue} BDT)<br>
                          <span class="muted">${topUpNote} • Receipt: ${p.confirmedReceipt ? "Confirmed ✓" : "Pending"}</span>
                        </li>`;
                      })
                      .join("")}
                  </ul>
                  ${
                    canConfirm
                      ? `<div class="card-actions">
                          <button type="button" class="small" onclick="confirmSwap(${c.id})">Confirm Item Receipt</button>
                         </div>`
                      : ""
                  }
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
        ? "All participants confirmed! Swap cycle is now COMPLETED."
        : "Your receipt is confirmed. Waiting for other participants.",
      "success"
    );
    await loadSwaps();
  } catch (err) {
    showMessage(err.message);
  }
};

swapForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(swapForm);
  try {
    const res = await api("/api/faria/swaps", {
      method: "POST",
      body: JSON.stringify({
        haveTitle: fd.get("haveTitle"),
        haveValue: Number(fd.get("haveValue")),
        wantTitle: fd.get("wantTitle"),
        wantValue: Number(fd.get("wantValue")),
      }),
    });
    swapForm.reset();
    showMessage(
      res.newCyclesFound > 0
        ? `Swap posted and matched into ${res.newCyclesFound} swap chain(s)!`
        : "Swap request posted. Waiting for matching participants.",
      "success"
    );
    await loadSwaps();
  } catch (err) {
    showMessage(err.message);
  }
});

loadSwaps();