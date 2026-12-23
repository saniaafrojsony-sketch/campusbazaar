const message = document.getElementById("message");
const notLoggedIn = document.getElementById("not-logged-in");
const notifBody = document.getElementById("notif-body");
const notifList = document.getElementById("notif-list");
const empty = document.getElementById("empty");
const unreadSummary = document.getElementById("unread-summary");
const markAllBtn = document.getElementById("mark-all-btn");
const filterForm = document.getElementById("filter-form");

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

function formatTime(value) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatCategory(category) {
  return String(category || "GENERAL")
    .toLowerCase()
    .replaceAll("_", " ");
}

function buildNotificationCard(item) {
  const card = document.createElement("article");
  card.className = "notif-card" + (item.read ? "" : " unread");

  const head = document.createElement("div");
  head.className = "food-head";

  const title = document.createElement("h3");
  title.textContent = item.title;
  head.appendChild(title);

  const badges = document.createElement("div");
  badges.className = "tags";

  const catTag = document.createElement("span");
  catTag.className = "tag";
  catTag.textContent = formatCategory(item.category);
  badges.appendChild(catTag);

  if (item.emailQueued) {
    const emailTag = document.createElement("span");
    emailTag.className = "tag";
    emailTag.textContent = "email queued";
    badges.appendChild(emailTag);
  }

  const stateBadge = document.createElement("span");
  stateBadge.className =
    "badge " + (item.read ? "badge-closed" : "badge-open");
  stateBadge.textContent = item.read ? "Read" : "New";
  badges.appendChild(stateBadge);

  head.appendChild(badges);
  card.appendChild(head);

  const body = document.createElement("p");
  body.textContent = item.message;
  card.appendChild(body);

  const foot = document.createElement("div");
  foot.className = "notif-foot";

  const time = document.createElement("span");
  time.className = "muted";
  time.textContent = formatTime(item.createdAt);
  foot.appendChild(time);

  if (!item.read) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "secondary small";
    btn.textContent = "Mark read";
    btn.dataset.id = String(item.id);
    foot.appendChild(btn);
  }

  card.appendChild(foot);
  return card;
}

async function loadNotifications() {
  const params = new URLSearchParams();
  const unreadOnly = filterForm.elements.namedItem("unreadOnly").value;
  const category = filterForm.elements.namedItem("category").value;

  if (unreadOnly === "true") params.set("unreadOnly", "true");
  if (category) params.set("category", category);

  const query = params.toString();
  const data = await api("/api/notifications" + (query ? "?" + query : ""));

  unreadSummary.textContent =
    data.unreadCount === 0
      ? "You are all caught up."
      : data.unreadCount === 1
      ? "1 unread alert"
      : data.unreadCount + " unread alerts";

  markAllBtn.disabled = data.unreadCount === 0;

  notifList.replaceChildren(
    ...data.notifications.map((item) => buildNotificationCard(item))
  );
  empty.classList.toggle("hidden", data.notifications.length > 0);

  if (typeof window.refreshNotificationBell === "function") {
    window.refreshNotificationBell();
  }
}

notifList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-id]");
  if (!button) return;

  button.disabled = true;
  hideMessage();

  try {
    await api("/api/notifications/" + button.dataset.id + "/read", {
      method: "PATCH",
    });
    await loadNotifications();
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
    button.disabled = false;
  }
});

markAllBtn.addEventListener("click", async () => {
  markAllBtn.disabled = true;
  hideMessage();

  try {
    await api("/api/notifications/read-all", { method: "PATCH" });
    await loadNotifications();
    showMessage("All notifications marked as read.", "success");
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
  }
});

filterForm.addEventListener("change", () => {
  hideMessage();
  loadNotifications().catch((error) => showMessage(error.message));
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST" });
  } catch (_error) {
    // Still redirect to login.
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

    document.getElementById("who").textContent = me.user.name;
    notifBody.classList.remove("hidden");
    await loadNotifications();
  } catch (error) {
    showMessage(error.message);
  }
})();
