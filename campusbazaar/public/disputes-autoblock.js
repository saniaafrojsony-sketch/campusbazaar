const message = document.getElementById("message");
const reportForm = document.getElementById("report-form");
const noshowForm = document.getElementById("noshow-form");
const reportsList = document.getElementById("reports-list");
const restrictedList = document.getElementById("restricted-list");
const emailsList = document.getElementById("emails-list");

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
 feature/disputes-autoblock-Faria

  if (res.status === 401) {
    location.href = "/login";
    throw new Error("Please log in first.");
  }
 main
  if (!res.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function setDefaultPickupTime() {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  document.getElementById("pickupAt").value = `${oneHourAgo.getFullYear()}-${pad(oneHourAgo.getMonth() + 1)}-${pad(oneHourAgo.getDate())}T${pad(oneHourAgo.getHours())}:${pad(oneHourAgo.getMinutes())}`;
}

async function loadDisputes() {
  try {
    const me = await api("/api/me");
    currentUser = me.user;
    if (!currentUser) {
 feature/disputes-autoblock-Faria
      showMessage("Please log in to file or manage reports.");

      location.href = "/login";
 main
      return;
    }

    const { reports, restrictedUsers, emailLogs } = await api("/api/disputes/overview");

    reportsList.innerHTML = reports.length
      ? reports
          .map((r) => {
            const canReply = r.status === "OPEN" && (currentUser.id === r.sellerId || currentUser.role === "ADMIN");
            const canResolve = r.status === "OPEN" && currentUser.role === "ADMIN";
            return `
              <article class="food-card">
                ${r.photoUrl ? `<img class="food-photo" src="${r.photoUrl}" alt="Evidence" />` : ""}
                <div class="food-body">
                  <div class="food-head">
                    <h3>${r.orderRef} (${r.reason})</h3>
                    <span class="badge ${r.status === "OPEN" ? "badge-sold-out" : "badge-open"}">${r.status}</span>
                  </div>
                  <p class="muted">Buyer: ${r.reporter.name} | Seller: ${r.seller.name}</p>
                  <p>${r.description}</p>
                  ${r.sellerReply ? `<p class="muted"><strong>Seller reply:</strong> ${r.sellerReply}</p>` : ""}
                  ${r.adminNote ? `<p class="muted"><strong>Admin note:</strong> ${r.adminNote}</p>` : ""}
                  ${
                    canReply
                      ? `<div class="card-actions">
                          <button type="button" class="small secondary" onclick="replyReport(${r.id})">Add Seller Reply</button>
                         </div>`
                      : ""
                  }
                  ${
                    canResolve
                      ? `<div class="card-actions">
                          <button type="button" class="small" onclick="resolveReport(${r.id}, 'UPHELD_REFUND')">Refund</button>
                          <button type="button" class="small secondary" onclick="resolveReport(${r.id}, 'UPHELD_WARN')">Warn</button>
                          <button type="button" class="small secondary" onclick="resolveReport(${r.id}, 'REJECTED')">Reject</button>
                         </div>`
                      : ""
                  }
                </div>
              </article>`;
          })
          .join("")
      : `<p class="muted">No dispute reports found.</p>`;

    restrictedList.innerHTML = restrictedUsers.length
      ? restrictedUsers
          .map(
            (u) => `
          <article class="food-card">
            <div class="food-body">
              <div class="food-head">
                <h3>${u.name} (${u.role})</h3>
                <span class="badge badge-sold-out">${u.isSuspended ? "SUSPENDED" : "BLOCKED"}</span>
              </div>
              <p class="muted">${u.email}</p>
              <p>${u.suspendedReason || `Missed pickups: ${u.missedPickupCount}. Blocked until ${new Date(u.blockedUntil).toLocaleString()}`}</p>
              ${
                currentUser.role === "ADMIN"
                  ? `<button type="button" class="small" onclick="unblockUser(${u.id})">Lift Restriction</button>`
                  : ""
              }
            </div>
          </article>`
          )
          .join("")
      : `<p class="muted">No suspended or blocked users.</p>`;

    emailsList.innerHTML = emailLogs.length
      ? emailLogs
          .map(
            (e) => `
          <div style="border-bottom: 1px solid var(--line); padding: 10px 0;">
            <strong>To: ${e.emailTo}</strong> — ${e.subject} <span class="muted">(${new Date(e.sentAt).toLocaleString()})</span>
            <p class="muted" style="margin: 4px 0 0; white-space: pre-line;">${e.body}</p>
          </div>`
          )
          .join("")
      : `<p class="muted">No automated emails triggered yet.</p>`;
  } catch (err) {
    showMessage(err.message);
  }
}

window.replyReport = async function (id) {
  const sellerReply = prompt("Enter seller's explanation/reply:");
  if (!sellerReply) return;
  try {
    await api(`/api/disputes/reports/${id}/reply`, {
      method: "PATCH",
      body: JSON.stringify({ sellerReply }),
    });
    showMessage("Reply submitted.", "success");
    await loadDisputes();
  } catch (err) {
    showMessage(err.message);
  }
};

window.resolveReport = async function (id, decision) {
  const adminNote = prompt(`Admin resolution note for ${decision}:`) || "";
  try {
    const res = await api(`/api/disputes/reports/${id}/resolve`, {
      method: "PATCH",
      body: JSON.stringify({ decision, adminNote }),
    });
    showMessage(
      res.autoSuspended
        ? "Report resolved. Seller reached 3 upheld reports in 30 days and was automatically suspended!"
        : `Report resolved as ${decision}.`,
      "success"
    );
    await loadDisputes();
  } catch (err) {
    showMessage(err.message);
  }
};

window.unblockUser = async function (userId) {
  try {
    await api(`/api/disputes/users/${userId}/unblock`, { method: "PATCH" });
    showMessage("Restriction lifted.", "success");
    await loadDisputes();
  } catch (err) {
    showMessage(err.message);
  }
};

reportForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(reportForm);
  try {
    await api("/api/disputes/reports", {
      method: "POST",
      body: JSON.stringify({
        orderRef: fd.get("orderRef"),
        sellerId: Number(fd.get("sellerId")),
        reason: fd.get("reason"),
        pickupAt: fd.get("pickupAt"),
        photoUrl: fd.get("photoUrl"),
        description: fd.get("description"),
      }),
    });
    reportForm.reset();
    setDefaultPickupTime();
    showMessage("Report filed successfully.", "success");
    await loadDisputes();
  } catch (err) {
    showMessage(err.message);
  }
});

noshowForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(noshowForm);
  try {
    const res = await api("/api/disputes/no-shows", {
      method: "POST",
      body: JSON.stringify({
        studentId: Number(fd.get("studentId")),
        orderRef: fd.get("orderRef"),
      }),
    });
    noshowForm.reset();
    showMessage(
      res.autoBlocked
        ? "No-show logged. Student reached 3 missed pickups and is blocked for 7 days (email sent)."
        : "No-show logged.",
      "success"
    );
    await loadDisputes();
  } catch (err) {
    showMessage(err.message);
  }
});

setDefaultPickupTime();
loadDisputes();