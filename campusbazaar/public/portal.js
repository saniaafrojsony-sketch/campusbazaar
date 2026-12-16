// Reveal admin-only portal cards only when the logged-in user is an admin.
(async () => {
  try {
    const response = await fetch("/api/me");
    if (!response.ok) return;
    const data = await response.json();
    if (!data.user) return;

    if (data.user.role === "ADMIN") {
      document.querySelectorAll(".admin-only").forEach((el) => {
        el.classList.remove("hidden");
      });
    }
  } catch (_error) {
    // Leave admin cards hidden when offline or logged out.
  }
})();
