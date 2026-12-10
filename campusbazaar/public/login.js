const message = document.getElementById("message");
const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");
const authForms = document.getElementById("auth-forms");
const loggedInBox = document.getElementById("logged-in");

// ---------- Small helpers ----------

function showMessage(text, type = "error") {
  message.textContent = text;
  message.className = "message" + (type === "success" ? " success" : "");
}

function hideMessage() {
  message.className = "message hidden";
}

// Send JSON to the server and throw a readable error when it fails.
async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Something went wrong.");
  }

  return data;
}

function showLoggedIn(user) {
  document.getElementById("who").textContent = user.name + " (" + user.email + ")";

  const roleNames = {
    STUDENT: "Student account",
    SELLER: "Food seller account",
    ADMIN: "Admin account",
  };
  document.getElementById("role").textContent = roleNames[user.role] || user.role;

  document
    .getElementById("dashboard-link")
    .classList.toggle("hidden", user.role !== "SELLER");

  document
    .getElementById("admin-link")
    .classList.toggle("hidden", user.role !== "ADMIN");

  loggedInBox.classList.remove("hidden");
  authForms.classList.add("hidden");
  hideMessage();
}

// ---------- Tab switching ----------

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((other) => {
      other.classList.toggle("active", other === tab);
    });

    document.querySelectorAll(".auth-form").forEach((form) => {
      form.classList.add("hidden");
    });

    document.getElementById(tab.dataset.form).classList.remove("hidden");
    hideMessage();
  });
});

// ---------- Log in ----------

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideMessage();

  const form = new FormData(loginForm);
  const button = loginForm.querySelector("button");
  button.disabled = true;

  try {
    const data = await api("/api/login", {
      method: "POST",
      body: JSON.stringify({
        email: form.get("email"),
        password: form.get("password"),
      }),
    });

    showLoggedIn(data.user);
  } catch (error) {
    showMessage(error.message);
  } finally {
    button.disabled = false;
  }
});

// ---------- Register ----------

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideMessage();

  const form = new FormData(registerForm);
  const button = registerForm.querySelector("button");
  button.disabled = true;

  try {
    const data = await api("/api/register", {
      method: "POST",
      body: JSON.stringify({
        name: form.get("name"),
        email: form.get("email"),
        password: form.get("password"),
        role: form.get("role"),
      }),
    });

    showLoggedIn(data.user);
  } catch (error) {
    showMessage(error.message);
  } finally {
    button.disabled = false;
  }
});

// ---------- Log out ----------

document.getElementById("logout-btn").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST" });
    location.reload();
  } catch (error) {
    showMessage(error.message);
  }
});

// ---------- On page load ----------

(async () => {
  try {
    const data = await api("/api/me");
    if (data.user) {
      showLoggedIn(data.user);
    }
  } catch (error) {
    // Not logged in yet, nothing to do.
  }
})();
