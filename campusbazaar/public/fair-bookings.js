const message = document.getElementById("message");
const who = document.getElementById("who");
const loginLink = document.getElementById("login-link");
const logoutBtn = document.getElementById("logout-btn");
const roleNote = document.getElementById("role-note");
const adminBody = document.getElementById("admin-body");
const repBody = document.getElementById("rep-body");
const fairForm = document.getElementById("fair-form");
const clubRepsBody = document.getElementById("club-reps-body");
const fairsHeading = document.getElementById("fairs-heading");
const noFairs = document.getElementById("no-fairs");
const adminFairs = document.getElementById("admin-fairs");
const calendarList = document.getElementById("calendar-list");
const myApplications = document.getElementById("my-applications");
const noApplications = document.getElementById("no-applications");
const myNotifications = document.getElementById("my-notifications");
const noNotifications = document.getElementById("no-notifications");

let currentUser = null;
let fairs = [];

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
  return new Date(value).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatTime(value) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function isPastFair(fair) {
  return String(fair.date).slice(0, 10) < todayIsoDate();
}

function statusLabel(status) {
  if (status === "APPROVED") return "Approved";
  if (status === "REJECTED") return "Rejected";
  return "Pending";
}

function statusClass(status) {
  if (status === "APPROVED") return "badge-open";
  if (status === "REJECTED") return "badge-sold-out";
  return "badge-closed";
}

function setDefaultFairDate() {
  const field = fairForm.elements.namedItem("date");
  field.min = todayIsoDate();
  if (!field.value) {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    field.value = tomorrow.toISOString().slice(0, 10);
  }
}

function fairSummaryHtml(fair) {
  return (
    '<p class="food-price">' +
    formatDate(fair.date) +
    "</p>" +
    '<p class="muted">Location: ' +
    escapeHtml(fair.location) +
    "</p>" +
    '<p class="muted">Stalls: ' +
    fair.totalStalls +
    " total - " +
    fair.approvedStalls +
    " approved - " +
    fair.remainingStalls +
    " remaining</p>" +
    '<p class="muted">Per-club limit: ' +
    fair.perClubLimit +
    " - Pending applications: " +
    fair.pendingCount +
    "</p>"
  );
}

// ---------- Admin view ----------

function renderClubReps(users) {
  if (!users.length) {
    clubRepsBody.innerHTML = '<p class="muted">No user accounts yet.</p>';
    return;
  }

  clubRepsBody.innerHTML =
    '<div class="table-wrap"><table class="data-table">' +
    "<thead><tr><th>User</th><th>Role</th><th>Club name</th><th>Status</th>" +
    "<th>Action</th></tr></thead><tbody>" +
    users
      .map(
        (user) =>
          "<tr>" +
          "<td><strong>" +
          escapeHtml(user.name) +
          '</strong><br><span class="muted">' +
          escapeHtml(user.email) +
          "</span></td>" +
          "<td>" +
          escapeHtml(user.role) +
          "</td>" +
          '<td><input class="table-input" data-club-input="' +
          user.id +
          '" type="text" maxlength="80" value="' +
          escapeHtml(user.clubName || "") +
          '" placeholder="Club name" /></td>' +
          "<td>" +
          (user.clubRepApproved
            ? '<span class="badge badge-open">Approved</span>'
            : '<span class="badge badge-closed">Not approved</span>') +
          "</td><td>" +
          (user.clubRepApproved
            ? '<button type="button" class="small secondary" data-action="unapprove-rep" data-id="' +
              user.id +
              '">Remove approval</button>'
            : '<button type="button" class="small" data-action="approve-rep" data-id="' +
              user.id +
              '">Approve</button>') +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table></div>";
}

async function loadClubReps() {
  try {
    const data = await api("/api/admin/club-reps");
    renderClubReps(data.users);
  } catch (error) {
    clubRepsBody.innerHTML =
      '<p class="muted">' + escapeHtml(error.message) + "</p>";
  }
}

function renderAdminFairs(detailById) {
  noFairs.classList.toggle("hidden", fairs.length > 0);
  adminFairs.innerHTML = fairs
    .map((fair) => {
      const detail = detailById.get(fair.id);
      const applications = detail ? detail.applications : [];

      const appsHtml = applications.length
        ? '<div class="table-wrap"><table class="data-table">' +
          "<thead><tr><th>Club / representative</th><th>Requested</th>" +
          "<th>Earlier stalls</th><th>Status</th><th>Action / note</th></tr></thead><tbody>" +
          applications
            .map((app) => {
              let action = "";
              if (app.status === "PENDING") {
                action =
                  '<button type="button" class="small" data-action="approve" data-id="' +
                  app.id +
                  '">Approve</button> ' +
                  '<button type="button" class="small secondary" data-action="reject" data-id="' +
                  app.id +
                  '">Reject</button>';
              } else if (app.status === "APPROVED") {
                const codes = (app.stalls || [])
                  .map((stall) => stall.stallCode)
                  .join(", ");
                action =
                  '<span class="muted">' +
                  escapeHtml(app.decisionNote || "Approved") +
                  (codes ? " - Stalls: " + escapeHtml(codes) : "") +
                  "</span>";
              } else {
                action =
                  '<span class="muted">' +
                  escapeHtml(app.decisionNote || "Rejected") +
                  "</span>";
              }

              return (
                "<tr><td><strong>" +
                escapeHtml(app.clubName) +
                '</strong><br><span class="muted">' +
                escapeHtml(app.rep ? app.rep.name + " (" + app.rep.email + ")" : "") +
                "</span></td><td>" +
                app.requestedStalls +
                "</td><td>" +
                app.priorStalls +
                "</td><td><span class=\"badge " +
                statusClass(app.status) +
                '">' +
                statusLabel(app.status) +
                "</span></td><td>" +
                action +
                "</td></tr>"
              );
            })
            .join("") +
          "</tbody></table></div>"
        : '<p class="muted">No stall applications yet.</p>';

      return (
        '<article class="food-card"><div class="food-body">' +
        '<div class="food-head"><h3>' +
        escapeHtml(fair.name) +
        "</h3>" +
        (isPastFair(fair)
          ? '<span class="badge badge-closed">Past</span>'
          : '<span class="badge badge-open">Upcoming</span>') +
        "</div>" +
        fairSummaryHtml(fair) +
        '<button type="button" class="small secondary" data-action="auto-allocate" data-fair-id="' +
        fair.id +
        '"' +
        (fair.pendingCount > 0 ? "" : " disabled") +
        ">Auto-allocate pending by priority</button>" +
        '<div class="fair-apps">' +
        appsHtml +
        "</div>" +
        "</div></article>"
      );
    })
    .join("");
}

async function loadAdminFairDetails() {
  const details = await Promise.all(
    fairs.map((fair) => api("/api/fairs/" + fair.id)),
  );
  const detailById = new Map(
    details.map((item) => [item.fair.id, item.fair]),
  );
  renderAdminFairs(detailById);
}

// ---------- Approved representative view ----------

function renderCalendar() {
  noFairs.classList.toggle("hidden", fairs.length > 0);
  calendarList.innerHTML = fairs
    .map((fair) => {
      let action = "";

      if (currentUser && currentUser.role !== "ADMIN") {
        if (!currentUser.clubRepApproved || !currentUser.clubName) {
          action =
            '<p class="muted">Your account is not approved as a club representative yet. Ask the admin to approve it.</p>';
        } else if (fair.myApplication) {
          const app = fair.myApplication;
          action =
            '<p class="muted">Your club application: ' +
            app.requestedStalls +
            ' stall(s) - <span class="badge ' +
            statusClass(app.status) +
            '">' +
            statusLabel(app.status) +
            "</span></p>";
        } else if (isPastFair(fair)) {
          action = '<p class="muted">This fair date has already passed.</p>';
        } else {
          action =
            '<form class="apply-form" data-fair-id="' +
            fair.id +
            '">' +
            '<label>Stalls requested (max ' +
            fair.perClubLimit +
            ')' +
            '<input name="requestedStalls" type="number" min="1" max="' +
            fair.perClubLimit +
            '" value="1" required /></label>' +
            '<button type="submit" class="small">Apply for stalls</button>' +
            "</form>";
        }
      } else if (!currentUser) {
        action =
          '<p class="muted"><a href="/login">Log in</a> as an approved club representative to apply.</p>';
      }

      return (
        '<article class="food-card"><div class="food-body">' +
        '<div class="food-head"><h3>' +
        escapeHtml(fair.name) +
        "</h3>" +
        (isPastFair(fair)
          ? '<span class="badge badge-closed">Past</span>'
          : '<span class="badge badge-open">Upcoming</span>') +
        "</div>" +
        fairSummaryHtml(fair) +
        action +
        "</div></article>"
      );
    })
    .join("");
}

async function loadMyApplications() {
  const data = await api("/api/fairs/applications/mine");
  const applications = data.applications || [];

  noApplications.classList.toggle("hidden", applications.length > 0);
  myApplications.innerHTML = applications
    .map((app) => {
      const codes = (app.stalls || [])
        .map((stall) => stall.stallCode)
        .join(", ");
      return (
        '<article class="food-card"><div class="food-body">' +
        '<div class="food-head"><h3>' +
        escapeHtml(app.fair ? app.fair.name : "Fair") +
        "</h3>" +
        '<span class="badge ' +
        statusClass(app.status) +
        '">' +
        statusLabel(app.status) +
        "</span></div>" +
        (app.fair
          ? '<p class="muted">' +
            formatDate(app.fair.date) +
            " - " +
            escapeHtml(app.fair.location) +
            "</p>"
          : "") +
        '<p class="muted">Requested stalls: ' +
        app.requestedStalls +
        " - Earlier approved stalls: " +
        app.priorStalls +
        "</p>" +
        (app.decisionNote
          ? '<p class="muted">' + escapeHtml(app.decisionNote) + "</p>"
          : "") +
        (codes
          ? '<p class="muted">Your stall code(s): ' + escapeHtml(codes) + "</p>"
          : "") +
        "</div></article>"
      );
    })
    .join("");
}

async function loadMyNotifications() {
  const data = await api("/api/fairs/notifications/mine");
  const notifications = data.notifications || [];

  noNotifications.classList.toggle("hidden", notifications.length > 0);
  myNotifications.innerHTML = notifications
    .map(
      (note) =>
        '<div class="log-item"><strong>' +
        escapeHtml(note.subject) +
        '</strong> <span class="muted">' +
        formatTime(note.sentAt) +
        '</span><p class="muted log-body">' +
        escapeHtml(note.body) +
        "</p></div>",
    )
    .join("");
}

// ---------- Load ----------

async function loadAll() {
  const data = await api("/api/fairs");
  fairs = data.fairs || [];

  if (currentUser && currentUser.role === "ADMIN") {
    await loadAdminFairDetails();
    return;
  }

  renderCalendar();

  if (currentUser && currentUser.clubRepApproved && currentUser.clubName) {
    await loadMyApplications();
    await loadMyNotifications();
  }
}

// ---------- Events ----------

fairForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideMessage();

  const formData = new FormData(fairForm);
  const button = fairForm.querySelector("button[type='submit']");
  button.disabled = true;

  try {
    await api("/api/fairs", {
      method: "POST",
      body: JSON.stringify({
        name: formData.get("name"),
        location: formData.get("location"),
        date: formData.get("date"),
        totalStalls: Number(formData.get("totalStalls")),
        perClubLimit: Number(formData.get("perClubLimit")),
      }),
    });
    fairForm.reset();
    setDefaultFairDate();
    showMessage("Fair created. Representatives can now apply.", "success");
    await loadAll();
  } catch (error) {
    showMessage(error.message);
  } finally {
    button.disabled = false;
  }
});

clubRepsBody.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const id = button.dataset.id;
  const approve = button.dataset.action === "approve-rep";
  const input = clubRepsBody.querySelector(
    'input[data-club-input="' + id + '"]',
  );
  const clubName = input ? input.value.trim() : "";

  if (approve && !clubName) {
    showMessage("Enter a club name before approving this representative.");
    return;
  }

  hideMessage();
  button.disabled = true;

  try {
    await api("/api/admin/club-reps/" + id, {
      method: "PATCH",
      body: JSON.stringify({ approved: approve, clubName }),
    });
    showMessage(
      approve
        ? "Club representative approved."
        : "Club representative approval removed.",
      "success",
    );
    await loadClubReps();
  } catch (error) {
    showMessage(error.message);
    button.disabled = false;
  }
});

adminFairs.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const action = button.dataset.action;
  hideMessage();
  button.disabled = true;

  try {
    if (action === "approve") {
      const note = prompt("Approval note (optional):");
      if (note === null) {
        button.disabled = false;
        return;
      }
      await api("/api/fairs/applications/" + button.dataset.id + "/approve", {
        method: "PATCH",
        body: JSON.stringify({ note }),
      });
      showMessage("Application approved and representative notified.", "success");
    } else if (action === "reject") {
      const note = prompt("Rejection reason (optional):");
      if (note === null) {
        button.disabled = false;
        return;
      }
      await api("/api/fairs/applications/" + button.dataset.id + "/reject", {
        method: "PATCH",
        body: JSON.stringify({ note }),
      });
      showMessage("Application rejected and representative notified.", "success");
    } else if (action === "auto-allocate") {
      if (
        !confirm(
          "Approve pending applications in priority order (clubs with fewer stalls in earlier fairs go first) until the fair is full? Remaining applications will be rejected.",
        )
      ) {
        button.disabled = false;
        return;
      }
      const result = await api(
        "/api/fairs/" + button.dataset.fairId + "/auto-allocate",
        { method: "POST" },
      );
      showMessage(
        "Auto-allocation done: " +
          result.approved +
          " approved, " +
          result.rejected +
          " rejected.",
        "success",
      );
    }

    await loadAll();
  } catch (error) {
    showMessage(error.message);
    button.disabled = false;
  }
});

calendarList.addEventListener("submit", async (event) => {
  const form = event.target.closest("form.apply-form");
  if (!form) return;
  event.preventDefault();
  hideMessage();

  const formData = new FormData(form);
  const button = form.querySelector("button");
  button.disabled = true;

  try {
    await api("/api/fairs/" + form.dataset.fairId + "/applications", {
      method: "POST",
      body: JSON.stringify({
        requestedStalls: Number(formData.get("requestedStalls")),
      }),
    });
    showMessage(
      "Stall application sent. The admin will review it and notify you.",
      "success",
    );
    await loadAll();
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
    button.disabled = false;
  }
});

logoutBtn.addEventListener("click", async () => {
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
    currentUser = me.user;
    setDefaultFairDate();

    if (currentUser) {
      who.textContent = currentUser.name;
      loginLink.classList.add("hidden");
      logoutBtn.classList.remove("hidden");

      if (currentUser.role === "ADMIN") {
        roleNote.textContent =
          "Admin view: create fairs, approve club representatives, review stall applications and auto-allocate stalls by priority.";
        adminBody.classList.remove("hidden");
        calendarList.classList.add("hidden");
        adminFairs.classList.remove("hidden");
        fairsHeading.textContent = "Fairs and stall applications";
        await loadClubReps();
        await loadAll();
        return;
      }

      if (currentUser.clubRepApproved && currentUser.clubName) {
        roleNote.textContent =
          "You are booking stalls for " + currentUser.clubName + ".";
        repBody.classList.remove("hidden");
        await loadAll();
        return;
      }

      roleNote.textContent =
        "Your account is not approved as a club representative yet. Ask the admin to approve your club representative account.";
      await loadAll();
      return;
    }

    roleNote.innerHTML =
      'You can browse fairs below. <a href="/login">Log in</a> as an approved club representative to apply for a stall.';
    await loadAll();
  } catch (error) {
    showMessage(error.message);
  }
})();
