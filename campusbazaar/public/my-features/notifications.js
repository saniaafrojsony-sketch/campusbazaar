// Notifications inbox (and a button for the admin to run price drops now).
const list = document.getElementById("list");
const empty = document.getElementById("empty");

async function loadNotifications() {
  const data = await api("/api/notifications");

  list.innerHTML = data.notifications
    .map((n) =>
      '<div class="row-item' + (n.isRead ? "" : " unread") + '">' +
      "<div><strong>" + escapeHtml(n.title) + "</strong><br />" +
      '<span class="muted">' + escapeHtml(n.message) + "</span><br />" +
      '<span class="muted">' + formatTime(n.createdAt) + "</span></div>" +
      (n.isRead ? "" : '<button type="button" class="secondary small" data-id="' + n.id + '">Mark read</button>') +
      "</div>"
    )
    .join("");

  empty.classList.toggle("hidden", data.notifications.length > 0);
}

list.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-id]");
  if (!button) return;

  await runAction(button, () =>
    send("PATCH", "/api/notifications/" + button.dataset.id + "/read"),
    null, loadNotifications);
});

document.getElementById("read-all").addEventListener("click", (event) => {
  runAction(event.target, () => send("PATCH", "/api/notifications/read-all"),
    null, loadNotifications);
});

document.getElementById("run-drops").addEventListener("click", (event) => {
  runAction(event.target, async () => {
    const result = await send("POST", "/api/admin/run-price-drops");
    showMessage(
      result.listingsChanged + " listing(s) dropped, " +
      result.notificationsSent + " seller notification(s) sent.", "success");
  }, null, loadNotifications);
});

startPage(null, async (user) => {
  document.getElementById("admin-panel").classList.toggle("hidden", user.role !== "ADMIN");
  await loadNotifications();
});
