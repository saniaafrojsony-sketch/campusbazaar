const message = document.getElementById("message");
const rentalForm = document.getElementById("rental-form");
const rentalsList = document.getElementById("rentals-list");
const reminderBtn = document.getElementById("reminder-btn");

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
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

async function loadRentals() {
  try {
    const me = await api("/api/me");
    currentUser = me.user;
    const { rentals } = await api("/api/faria/rentals");

    rentalsList.innerHTML = rentals.length
      ? rentals
          .map((r) => {
            const s = r.liveSettlement;
            const canRent = currentUser && r.status === "AVAILABLE" && r.ownerId !== currentUser.id;
            const canReturn = currentUser && r.status === "ACTIVE" && (r.ownerId === currentUser.id || currentUser.role === "ADMIN");

            return `
              <article class="food-card">
                <div class="food-body">
                  <div class="food-head">
                    <h3>${r.bookTitle}</h3>
                    <span class="badge ${r.status === "AVAILABLE" ? "badge-open" : r.status === "ACTIVE" ? "badge-sold-out" : "badge-closed"}">${r.status}</span>
                  </div>
                  ${r.courseCode ? `<p class="tags"><span class="tag">${r.courseCode}</span></p>` : ""}
                  <p class="muted">Owner: ${r.owner.name} | Period: ${r.rentalDays} days</p>
                  <p class="food-price">Fee: ${r.rentalFee} BDT | Deposit: ${r.depositAmount} BDT</p>
                  <p class="muted">Late Fee Rate: ${r.lateFeePerDay} BDT/day</p>
                  ${r.dueDate ? `<p class="muted">Due Date: ${new Date(r.dueDate).toLocaleString()} ${s.isDueSoon ? "<strong>(Due Soon!)</strong>" : ""}</p>` : ""}
                  ${r.renter ? `<p class="muted">Renter: ${r.renter.name} | Reminder Sent: ${r.reminderSent ? "Yes" : "No"}</p>` : ""}
                  ${
                    r.status === "ACTIVE"
                      ? `<p class="muted">Accrued Late Days: ${s.lateDays} | Est. Deduction: ${s.lateFeeDeducted} BDT | Est. Refund: ${s.depositRefunded} BDT</p>`
                      : ""
                  }
                  ${
                    r.status === "RETURNED"
                      ? `<p class="muted" style="color: var(--success);">Returned • Late Days: ${r.lateDays} • Deducted: ${r.lateFeeDeducted} BDT • Refunded: ${r.depositRefunded} BDT</p>`
                      : ""
                  }
                  <div class="card-actions">
                    ${canRent ? `<button type="button" class="small" onclick="rentBook(${r.id})">Pay Deposit &amp; Rent</button>` : ""}
                    ${canReturn ? `<button type="button" class="small" onclick="confirmReturn(${r.id})">Confirm Return &amp; Refund</button>` : ""}
                  </div>
                </div>
              </article>`;
          })
          .join("")
      : `<p class="muted">No book rental offers posted yet.</p>`;
  } catch (err) {
    showMessage(err.message);
  }
}

window.rentBook = async function (id) {
  try {
    await api(`/api/faria/rentals/${id}/rent`, { method: "POST" });
    showMessage("Book rented! Due date recorded.", "success");
    await loadRentals();
  } catch (err) {
    showMessage(err.message);
  }
};

window.confirmReturn = async function (id) {
  try {
    const { rental } = await api(`/api/faria/rentals/${id}/confirm-return`, { method: "PATCH" });
    showMessage(`Return confirmed. Late fee deducted: ${rental.lateFeeDeducted} BDT. Deposit refunded: ${rental.depositRefunded} BDT.`, "success");
    await loadRentals();
  } catch (err) {
    showMessage(err.message);
  }
};

rentalForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(rentalForm);
  try {
    await api("/api/faria/rentals", {
      method: "POST",
      body: JSON.stringify({
        bookTitle: fd.get("bookTitle"),
        courseCode: fd.get("courseCode"),
        rentalDays: Number(fd.get("rentalDays")),
        rentalFee: Number(fd.get("rentalFee")),
        depositAmount: Number(fd.get("depositAmount")),
      }),
    });
    rentalForm.reset();
    showMessage("Rental offer created.", "success");
    await loadRentals();
  } catch (err) {
    showMessage(err.message);
  }
});

reminderBtn.addEventListener("click", async () => {
  try {
    const res = await api("/api/faria/rentals/send-reminders", { method: "POST" });
    showMessage(`Sent ${res.remindersSent} due-date reminder(s).`, "success");
    await loadRentals();
  } catch (err) {
    showMessage(err.message);
  }
});

loadRentals();