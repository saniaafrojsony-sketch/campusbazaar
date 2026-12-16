const message = document.getElementById("message");
const notLoggedIn = document.getElementById("not-logged-in");
const paymentsBody = document.getElementById("payments-body");
const paymentForm = document.getElementById("payment-form");
const filterForm = document.getElementById("filter-form");
const ledgerBody = document.getElementById("ledger-body");
const emptyLedger = document.getElementById("empty-ledger");
const earnerSelect = document.getElementById("earner-select");
const methodSelect = document.getElementById("method-select");
const trxWrap = document.getElementById("trx-wrap");
const exportCsvLink = document.getElementById("export-csv-link");

let currentUser = null;

function showMessage(text, type = "error") {
  message.textContent = text;
  message.className = "message no-print" + (type === "success" ? " success" : "");
}

function hideMessage() {
  message.className = "message hidden no-print";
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

function statusBadgeClass(status) {
  if (status === "RELEASED" || status === "AUTHORIZED") return "badge-open";
  if (status === "DISPUTED" || status === "HELD") return "badge-sold-out";
  return "badge-closed";
}

function buildFilterQuery() {
  const params = new URLSearchParams();
  const status = filterForm.elements.namedItem("status").value;
  const taskType = filterForm.elements.namedItem("taskType").value;
  const month = filterForm.elements.namedItem("month").value;

  if (status) params.set("status", status);
  if (taskType) params.set("taskType", taskType);
  if (month) params.set("month", month);
  return params.toString();
}

function makeActionBtn(label, action, id, secondary = false) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "small" + (secondary ? " secondary" : "");
  btn.textContent = label;
  btn.dataset.action = action;
  btn.dataset.id = String(id);
  return btn;
}

function buildRow(p) {
  const tr = document.createElement("tr");

  // 1. ID / Date
  const tdDate = document.createElement("td");
  const idStrong = document.createElement("strong");
  idStrong.textContent = "#" + p.id;
  const br1 = document.createElement("br");
  const dateSpan = document.createElement("span");
  dateSpan.className = "muted";
  dateSpan.textContent = formatDate(p.createdAt);
  tdDate.append(idStrong, br1, dateSpan);
  tr.appendChild(tdDate);

  // 2. Task
  const tdTask = document.createElement("td");
  const labelDiv = document.createElement("div");
  labelDiv.textContent = p.taskLabel;
  const typeTag = document.createElement("span");
  typeTag.className = "tag";
  typeTag.textContent = p.taskType.replaceAll("_", " ");
  tdTask.append(labelDiv, typeTag);
  if (p.notes) {
    const noteEl = document.createElement("div");
    noteEl.className = "muted";
    noteEl.textContent = p.notes;
    tdTask.appendChild(noteEl);
  }
  tr.appendChild(tdTask);

  // 3. Payer -> Earner
  const tdParties = document.createElement("td");
  tdParties.textContent =
    (p.payer ? p.payer.name : "#" + p.payerId) +
    " → " +
    (p.earner ? p.earner.name : "#" + p.earnerId);
  tr.appendChild(tdParties);

  // 4. Method
  const tdMethod = document.createElement("td");
  tdMethod.textContent =
    p.method + (p.bkashTrxId ? " (" + p.bkashTrxId + ")" : "");
  tr.appendChild(tdMethod);

  // 5. Gross / Fee / Net
  const tdAmounts = document.createElement("td");
  const grossEl = document.createElement("strong");
  grossEl.textContent = money(p.amount);
  const subEl = document.createElement("div");
  subEl.className = "muted";
  subEl.textContent =
    "Fee " +
    p.feeRateSnapshot +
    "% (" +
    money(p.platformFee) +
    ") · Net " +
    money(p.netAmount);
  tdAmounts.append(grossEl, subEl);
  tr.appendChild(tdAmounts);

  // 6. Status + confirmations
  const tdStatus = document.createElement("td");
  const badge = document.createElement("span");
  badge.className = "badge " + statusBadgeClass(p.status);
  badge.textContent = p.status;
  tdStatus.appendChild(badge);

  if (p.isOverdueFlagged) {
    const flag = document.createElement("div");
    flag.className = "warning";
    flag.textContent = "Overdue confirmation";
    tdStatus.appendChild(flag);
  }

  const conf = document.createElement("div");
  conf.className = "muted";
  conf.textContent =
    "Payer: " +
    (p.payerConfirmed ? "✓" : "…") +
    " · Earner: " +
    (p.earnerConfirmed ? "✓" : "…");
  tdStatus.appendChild(conf);
  tr.appendChild(tdStatus);

  // 7. Actions
  const tdActions = document.createElement("td");
  tdActions.className = "no-print";
  const wrap = document.createElement("div");
  wrap.className = "row-actions";

  const isPayer = currentUser && p.payerId === currentUser.id;
  const isEarner = currentUser && p.earnerId === currentUser.id;

  if (!p.isImmutable) {
    if (isPayer && p.status === "PENDING") {
      if (p.method === "BKASH" && !p.bkashTrxId) {
        wrap.appendChild(makeActionBtn("Submit bKash", "submit-bkash", p.id));
      }
      if (!p.payerConfirmed) {
        wrap.appendChild(
          makeActionBtn("Mark Cash Paid", "submit-cash", p.id, true)
        );
      }
    }

    if (
      isEarner &&
      p.status === "PENDING" &&
      p.method === "CASH" &&
      p.payerConfirmed &&
      !p.earnerConfirmed
    ) {
      wrap.appendChild(
        makeActionBtn("Confirm Cash Received", "confirm-received", p.id)
      );
    }

    if (p.status === "HELD") {
      if (isPayer && !p.payerConfirmed) {
        wrap.appendChild(
          makeActionBtn("Confirm Done", "confirm-completion", p.id)
        );
      }
      if (isEarner && !p.earnerConfirmed) {
        wrap.appendChild(
          makeActionBtn("Confirm Done", "confirm-completion", p.id)
        );
      }
    }

    if ((isPayer || isEarner) && (p.status === "HELD" || p.status === "PENDING")) {
      wrap.appendChild(makeActionBtn("Dispute", "dispute", p.id, true));
    }
  } else {
    const lockSpan = document.createElement("span");
    lockSpan.className = "muted";
    lockSpan.textContent = "Locked";
    wrap.appendChild(lockSpan);
  }

  tdActions.appendChild(wrap);
  tr.appendChild(tdActions);
  return tr;
}

async function loadUsers() {
  const data = await api("/api/payments/users");
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Select recipient...";

  const options = data.users.map((u) => {
    const opt = document.createElement("option");
    opt.value = String(u.id);
    opt.textContent = `${u.name} (${u.email} · ${u.role})`;
    return opt;
  });

  earnerSelect.replaceChildren(placeholder, ...options);
}

async function loadAll() {
  const query = buildFilterQuery();
  exportCsvLink.href = "/api/payments/export.csv" + (query ? "?" + query : "");

  const [sumData, listData] = await Promise.all([
    api("/api/payments/summary"),
    api("/api/payments" + (query ? "?" + query : "")),
  ]);

  document.getElementById("sum-owe").textContent = money(
    sumData.summary.youOwe
  );
  document.getElementById("sum-owed").textContent = money(
    sumData.summary.youAreOwed
  );
  document.getElementById("sum-net").textContent = money(
    sumData.summary.netEarnings
  );
  document.getElementById("sum-escrow").textContent = money(
    sumData.summary.heldInEscrow
  );

  ledgerBody.replaceChildren(...listData.payments.map((p) => buildRow(p)));
  emptyLedger.classList.toggle("hidden", listData.payments.length > 0);

  if (typeof window.refreshNotificationBell === "function") {
    window.refreshNotificationBell();
  }
}

methodSelect.addEventListener("change", () => {
  trxWrap.classList.toggle("hidden", methodSelect.value !== "BKASH");
});

paymentForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideMessage();

  const btn = document.getElementById("create-pay-btn");
  btn.disabled = true;
  const fd = new FormData(paymentForm);

  try {
    const method = String(fd.get("method") || "BKASH");
    await api("/api/payments", {
      method: "POST",
      body: JSON.stringify({
        earnerId: Number(fd.get("earnerId")),
        taskType: String(fd.get("taskType")),
        taskLabel: String(fd.get("taskLabel") || "").trim(),
        amount: Number(fd.get("amount")),
        method,
        bkashTrxId:
          method === "BKASH" ? String(fd.get("bkashTrxId") || "").trim() : "",
        markPaid: method === "CASH",
        notes: String(fd.get("notes") || "").trim(),
      }),
    });

    paymentForm.reset();
    trxWrap.classList.remove("hidden");
    await loadAll();
    showMessage("Payment task created.", "success");
  } catch (error) {
    showMessage(error.message);
  } finally {
    btn.disabled = false;
  }
});

ledgerBody.addEventListener("click", async (event) => {
  const btn = event.target.closest("button[data-action]");
  if (!btn) return;

  hideMessage();
  const id = btn.dataset.id;
  const action = btn.dataset.action;

  try {
    if (action === "submit-bkash") {
      const trx = prompt("Enter your bKash Transaction ID:");
      if (!trx) return;
      await api("/api/payments/" + id + "/submit", {
        method: "POST",
        body: JSON.stringify({ method: "BKASH", bkashTrxId: trx.trim() }),
      });
      showMessage("bKash Transaction ID submitted for admin verification.", "success");
    } else if (action === "submit-cash") {
      if (!confirm("Mark this payment as paid in cash?")) return;
      await api("/api/payments/" + id + "/submit", {
        method: "POST",
        body: JSON.stringify({ method: "CASH" }),
      });
      showMessage("Cash marked as paid. Waiting for earner confirmation.", "success");
    } else if (action === "confirm-received") {
      if (!confirm("Confirm that you received the cash in full?")) return;
      await api("/api/payments/" + id + "/confirm-received", {
        method: "POST",
      });
      showMessage("Cash receipt confirmed. Sent to admin for verification.", "success");
    } else if (action === "confirm-completion") {
      if (!confirm("Confirm that the task is complete?")) return;
      await api("/api/payments/" + id + "/confirm-completion", {
        method: "POST",
      });
      showMessage("Task completion recorded.", "success");
    } else if (action === "dispute") {
      const reason = prompt("Briefly explain why you are disputing this payment:");
      if (reason === null) return;
      await api("/api/payments/" + id + "/dispute", {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      showMessage("Dispute opened and sent to the admin authorizer.", "success");
    }

    await loadAll();
  } catch (error) {
    showMessage(error.message);
  }
});

filterForm.addEventListener("submit", (event) => {
  event.preventDefault();
  hideMessage();
  loadAll().catch((err) => showMessage(err.message));
});

document.getElementById("reset-filter-btn").addEventListener("click", () => {
  filterForm.reset();
  hideMessage();
  loadAll().catch((err) => showMessage(err.message));
});

document.getElementById("print-btn").addEventListener("click", () => {
  window.print();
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
      notLoggedIn.classList.remove("hidden");
      return;
    }

    currentUser = me.user;
    document.getElementById("who").textContent = me.user.name;
    if (me.user.role === "ADMIN") {
      document.getElementById("admin-queue-link").classList.remove("hidden");
    }

    paymentsBody.classList.remove("hidden");
    await loadUsers();
    await loadAll();
  } catch (error) {
    showMessage(error.message);
  }
})();
