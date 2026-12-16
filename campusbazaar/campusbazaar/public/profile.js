const message = document.getElementById("message");
const body = document.getElementById("profile-body");
const notLoggedIn = document.getElementById("not-logged-in");
const form = document.getElementById("allergen-form");
const boxes = form.querySelectorAll('input[name="allergens"]');
const saveButton = document.getElementById("save-btn");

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

function fillProfile(user) {
  document.getElementById("profile-name").textContent = user.name;
  document.getElementById("profile-email").textContent = user.email;
  document.getElementById("profile-role").textContent =
    " · " + user.role.toLowerCase();
  document.getElementById("who").textContent = user.name;

  const saved = user.allergens || [];
  boxes.forEach((box) => {
    box.checked = saved.includes(box.value);
  });
}

// ---------- Save ----------

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideMessage();

  const allergens = Array.from(boxes)
    .filter((box) => box.checked)
    .map((box) => box.value);

  saveButton.disabled = true;

  try {
    const data = await api("/api/me", {
      method: "PATCH",
      body: JSON.stringify({ allergens }),
    });
    fillProfile(data.user);
    showMessage("Allergens saved.", "success");
  } catch (error) {
    if (error.status === 401) {
      location.href = "/login";
      return;
    }
    showMessage(error.message);
  } finally {
    saveButton.disabled = false;
  }
});

// ---------- Log out ----------

document.getElementById("logout-btn").addEventListener("click", async () => {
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
    const data = await api("/api/me");

    if (!data.user) {
      notLoggedIn.classList.remove("hidden");
      return;
    }

    fillProfile(data.user);
    body.classList.remove("hidden");
  } catch (error) {
    showMessage(error.message);
  }
})();
