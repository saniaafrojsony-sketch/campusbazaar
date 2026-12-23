// Topbar notification bell. Loaded on every page before the page's own script.
(function () {
  const topbar = document.querySelector(".topbar");
  if (!topbar) return;

  let link = document.getElementById("notif-bell");
  let badge = document.getElementById("notif-bell-count");

  if (!link) {
    link = document.createElement("a");
    link.id = "notif-bell";
    link.href = "/notifications";
    link.className = "notif-bell hidden";
    link.title = "Notifications";

    const label = document.createElement("span");
    label.textContent = "Alerts";

    badge = document.createElement("span");
    badge.id = "notif-bell-count";
    badge.className = "notif-count hidden";
    badge.textContent = "0";

    link.appendChild(label);
    link.appendChild(badge);

    // Place right before the Log out button (or at the end of the topbar).
    const logoutBtn = document.getElementById("logout-btn");
    if (logoutBtn && logoutBtn.parentNode === topbar) {
      topbar.insertBefore(link, logoutBtn);
    } else {
      topbar.appendChild(link);
    }
  }

  async function refreshNotificationBell() {
    try {
      const response = await fetch("/api/notifications/unread-count");
      if (!response.ok) {
        link.classList.add("hidden");
        return;
      }

      const data = await response.json();
      const count = Number(data.unreadCount) || 0;

      link.classList.remove("hidden");
      badge.textContent = String(count);
      badge.classList.toggle("hidden", count <= 0);
    } catch (_error) {
      // Quietly hide the bell if offline or unauthenticated.
    }
  }

  window.refreshNotificationBell = refreshNotificationBell;
  refreshNotificationBell();
})();
