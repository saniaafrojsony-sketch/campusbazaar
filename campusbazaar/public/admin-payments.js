const message = document.getElementById("message");
const notAdmin = document.getElementById("not-admin");
const queueBody = document.getElementById("queue-body");
const queueList = document.getElementById("queue-list");
const emptyQueue = document.getElementById("empty-queue");
const showHistory = document.getElementById("show-history");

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

function money(value) {
  return (
    Number(value || 0).toLocaleString(undefined, {
      maximumFractionDigits: 2,
    }) + " BDT"
  );
}

function formatDate(value) {
  return new Date(value).toLocaleDateString(undefined, {
    dateStyle: "medium",
  });
}

function makeBtn(label, action, id, secondary = false) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "small" + (secondary ? " secondary" : "");
  btn.textContent = label;
  btn.dataset.action = action;
  btn.dataset.id = String(id);
  return btn;
}

function buildQueueRow(p) {
  const tr = document.createElement("tr");

  const tdId = document.createElement("td");
  const st = document.createElement("strong");
  st.textContent = "#" + p.id;
  const br = document.createElement("br");
  const dt = document.createElement("span");
  dt.className = "muted";
  dt.textContent = formatDate(p.createdAt);
  tdId.append(st, br, dt);
  tr.appendChild(tdId);

  const tdTask = document.createElement("td");
  const lbl = document.createElement("div");
  lbl.textContent = p.taskLabel;
  const tag = document.createElement("span");
  tag.className = "tag";
  tag.textContent = p.taskType.replaceAll("_", " ");
  tdTask.append(lbl, tag);
  if (p.notes) {
    const n = document.createElement("div");
    n.className = "muted";
    n.textContent = p.notes;
    tdTask.appendChild(n);
  }
  tr.appendChild(tdTask);

  const tdParties = document.createElement("td");
  tdParties.textContent =
    (p.payer ? p.payer.name : "#" + p.payerId) +
    " → " +
    (p.earner ? p.earner.name : "#" + p.earnerId);
  tr.appendChild(tdParties);

  const tdMethod = document.createElement("td");
  tdMethod.textContent =
    p.method + (p.bkashTrxId ? " (" + p.bkashTrxId + ")" : "");
  tr.appendChild(tdMethod);

  const tdAmt = document.createElement("td");
  const g = document.createElement("strong");
  g.textContent = money(p.amount);
  const sub = document.createElement("div");
  sub.className = "muted";
  sub.textContent =
    "Fee " + money(p.platformFee) + " · Net " + money(p.netAmount);
  tdAmt.append(g, sub);
  tr.appendChild(tdAmt);

  const tdConf = document.createElement("td");
  const badge = document.createElement("span");
  badge.className =
    "badge " +
    (p.status === "RELEASED" || p.status === "AUTHORIZED"
      ? "badge-open"
      : p.status === "DISPUTED"
      ? "badge-sold-out"
      : "badge-closed");
  badge.textContent = p.status;
  tdConf.appendChild(badge);

  if (p.isOverdueFlagged) {
    const fl = document.createElement("div");
    fl.className = "warning";
    fl.textContent = "Flagged: unconfirmed";
    tdConf.appendChild(fl);
  }

  const cText = document.createElement("div");
  cText.className = "muted";
  cText.textContent =
    "Payer: " +
    (p.payerConfirmed ? "✓" : "No") +
    " | Earner: " +
    (p.earnerConfirmed ? "✓" : "No");
  tdConf.appendChild(cText);
  tr.appendChild(tdConf);

  const tdAct = document.createElement("td");
  const wrap = document.createElement("div");
  wrap.className = "row-actions";

  if (p.status === "PENDING") {
    wrap.appendChild(makeBtn("Authorize", "authorize", p.id));
    wrap.appendChild(makeBtn("Refund", "refund", p.id, true));
  } else if (p.status === "HELD") {
    if (p.payerConfirmed && p.earnerConfirmed) {
      wrap.appendChild(makeBtn("Release Net", "release", p.id));
    }
    wrap.appendChild(makeBtn("Refund", "refund", p.id, true));
    wrap.appendChild(makeBtn("Split 50/50", "split", p.id, true));
  } else if (p.status === "DISPUTED") {
    wrap.appendChild(makeBtn("Release Net", "release", p.id));
    wrap.appendChild(makeBtn("Refund", "refund", p.id, true));
    wrap.appendChild(makeBtn("Split 50/50", "split", p.id, true));
  }

  if (p.isImmutable && p.taskType !== "ADJUSTMENT") {
    wrap.appendChild(makeBtn("Adjustment", "adjust", p.id, true));
  }

  tdAct.appendChild(wrap);
  tr.appendChild(tdAct);
  return tr;
}

async function loadQueue() {
  const qs = showHistory.checked ? "?includeHistory=true" : "";
  const data = await api("/api/admin/payments/queue" + qs);

  queueList.replaceChildren(...data.queue.map((p) => buildQueueRow(p)));
  emptyQueue.classList.toggle("hidden", data.queue.length > 0);

  if (typeof window.refreshNotificationBell === "function") {
    window.refreshNotificationBell();
  }
}

queueList.addEventListener("click", async (event) => {
  const btn = event.target.closest("button[data-action]");
  if (!btn) return;

  hideMessage();
  const id = btn.dataset.id;
  const action = btn.dataset.action;

  try {
    if (action === "authorize") {
      await api("/api/admin/payments/" + id + "/authorize", { method: "POST" });
      showMessage("Payment authorized.", "success");
    } else if (action === "release") {
      await api("/api/admin/payments/" + id + "/release", { method: "POST" });
      showMessage("Net payout released to earner.", "success");
    } else if (action === "refund") {
      if (!confirm("Refund this payment in full to the payer?")) return;
      await api("/api/admin/payments/" + id + "/refund", { method: "POST" });
      showMessage("Payment refunded.", "success");
    } else if (action === "split") {
      const pctRaw = prompt(
        "Enter percentage to release to earner (1 to 99):",
        "50"
      );
      if (pctRaw === null) return;
      await api("/api/admin/payments/" + id + "/split", {
        method: "POST",
        body: JSON.stringify({ earnerPercent: Number(pctRaw) }),
      });
      showMessage(
        "Payment split settled and linked adjustment entry created.",
        "success"
      );
    } else if (action === "adjust") {
      const amtRaw = prompt(
        "Adjustment amount in BDT (negative to deduct, positive to add):"
      );
      if (!amtRaw) return;
      const reason = prompt("Reason for this adjustment entry:");
      if (!reason) return;
      await api("/api/admin/payments/" + id + "/adjust", {
        method: "POST",
        body: JSON.stringify({
          amount: Number(amtRaw),
          reason: reason.trim(),
        }),
      });
      showMessage("Adjustment entry recorded in ledger.", "success");
    }

    await loadQueue();
  } catch (error) {
    showMessage(error.message);
  }
});

showHistory.addEventListener("change", () => {
  loadQueue().catch((err) => showMessage(err.message));
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST" });
  } catch (_error) {
    // Redirect regardless.
  }
  location.href = "/login";
});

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

    queueBody.classList.remove("hidden");
    await loadQueue();
  } catch (error) {
    showMessage(error.message);
  }
})();
