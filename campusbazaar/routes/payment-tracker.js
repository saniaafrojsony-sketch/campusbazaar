const express = require("express");
const prisma = require("../db");
const { notify, notifyAdmins } = require("../lib/notify");

const router = express.Router();

const TASK_TYPES = [
  "BOOK_PURCHASE",
  "FOOD_ORDER",
  "RENTAL",
  "SWAP_TOPUP",
  "STALL_BOOKING",
  "TUTORING_HELP",
  "ADJUSTMENT",
];

const METHODS = ["BKASH", "CASH"];
const STATUSES = [
  "PENDING",
  "HELD",
  "AUTHORIZED",
  "RELEASED",
  "REFUNDED",
  "DISPUTED",
];

function roundMoney(value) {
  return Math.round(Number(value) * 100) / 100;
}

function requireLogin(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  if (req.session.user.role !== "ADMIN") {
    return res.status(403).json({ error: "Only the admin can do this." });
  }
  next();
}

async function getPaymentSettings() {
  const row = await prisma.platformSetting.findUnique({ where: { id: 1 } });
  return {
    platformFeePercent: Number(row?.platformFeePercent ?? 5),
    paymentUnconfirmedDays: Number(row?.paymentUnconfirmedDays ?? 3),
  };
}

function isOverdue(payment, unconfirmedDays) {
  if (payment.status !== "PENDING" && payment.status !== "HELD") {
    return false;
  }
  if (payment.payerConfirmed && payment.earnerConfirmed) {
    return false;
  }
  const cutoffMs = unconfirmedDays * 24 * 60 * 60 * 1000;
  return Date.now() - new Date(payment.createdAt).getTime() >= cutoffMs;
}

// Rule 6: Remind both sides if a payment stays unconfirmed past threshold days,
// and attach isOverdueFlagged so the authorizer queue highlights it.
async function checkAndDecorateOverdue(payments, unconfirmedDays) {
  const decorated = [];
  for (const p of payments) {
    const overdue = isOverdue(p, unconfirmedDays);
    if (overdue) {
      await Promise.all([
        notify({
          userId: p.payerId,
          category: "PAYMENT_REMINDER",
          title: `Payment confirmation overdue (#${p.id})`,
          message: `"${p.taskLabel}" (${p.amount} BDT) has been unconfirmed for over ${unconfirmedDays} days.`,
          dedupeKey: `payment-overdue-payer:${p.id}`,
          emailQueued: true,
        }),
        notify({
          userId: p.earnerId,
          category: "PAYMENT_REMINDER",
          title: `Payment confirmation overdue (#${p.id})`,
          message: `"${p.taskLabel}" (${p.amount} BDT) has been unconfirmed for over ${unconfirmedDays} days.`,
          dedupeKey: `payment-overdue-earner:${p.id}`,
          emailQueued: true,
        }),
      ]);
    }
    decorated.push({ ...p, isOverdueFlagged: overdue });
  }
  return decorated;
}

function parseMonthRange(monthStr) {
  const clean = String(monthStr || "").trim();
  if (!/^\d{4}-\d{2}$/.test(clean)) return null;
  const [yearStr, monStr] = clean.split("-");
  const year = Number(yearStr);
  const monthIdx = Number(monStr) - 1;
  if (monthIdx < 0 || monthIdx > 11) return null;

  const start = new Date(Date.UTC(year, monthIdx, 1, 0, 0, 0));
  const end = new Date(Date.UTC(year, monthIdx + 1, 1, 0, 0, 0));
  return { start, end };
}

function buildUserLedgerWhere(req, userId, isAdminAll = false) {
  const status = String(req.query.status || "").trim().toUpperCase();
  const taskType = String(req.query.taskType || "").trim().toUpperCase();
  const monthRange = parseMonthRange(req.query.month);

  const where = isAdminAll
    ? {}
    : { OR: [{ payerId: userId }, { earnerId: userId }] };

  if (STATUSES.includes(status)) {
    where.status = status;
  }
  if (TASK_TYPES.includes(taskType)) {
    where.taskType = taskType;
  }
  if (monthRange) {
    where.createdAt = { gte: monthRange.start, lt: monthRange.end };
  }

  return where;
}

// Directory of campus users (id, name, email, role) so payers can pick an earner.
router.get("/payments/users", requireLogin, async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      where: {
        id: { not: req.session.user.id },
        role: { not: "ADMIN" },
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true, role: true },
    });

    res.json({ users });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load campus users." });
  }
});

// Create a payment task (caller is the payer).
router.post("/payments", requireLogin, async (req, res) => {
  try {
    const payerId = req.session.user.id;
    let earnerId = req.body.earnerId ? Number(req.body.earnerId) : null;
    const earnerEmail = String(req.body.earnerEmail || "").trim().toLowerCase();

    if ((!earnerId || !Number.isInteger(earnerId)) && earnerEmail) {
      const found = await prisma.user.findUnique({
        where: { email: earnerEmail },
      });
      if (found) earnerId = found.id;
    }

    if (!Number.isInteger(earnerId) || earnerId <= 0) {
      return res
        .status(400)
        .json({ error: "Choose a valid earner (recipient) account." });
    }

    if (earnerId === payerId) {
      return res
        .status(400)
        .json({ error: "Payer and earner must be two different accounts." });
    }

    const earner = await prisma.user.findUnique({ where: { id: earnerId } });
    if (!earner) {
      return res.status(404).json({ error: "Earner account not found." });
    }

    const taskType = String(req.body.taskType || "TUTORING_HELP")
      .trim()
      .toUpperCase();
    if (!TASK_TYPES.includes(taskType) || taskType === "ADJUSTMENT") {
      return res.status(400).json({ error: "Choose a valid task type." });
    }

    const taskLabel = String(req.body.taskLabel || "").trim();
    if (taskLabel.length < 2 || taskLabel.length > 120) {
      return res
        .status(400)
        .json({ error: "Task description must be 2 to 120 characters." });
    }

    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount < 1 || amount > 500000) {
      return res
        .status(400)
        .json({ error: "Amount must be between 1 and 500000 BDT." });
    }

    const method = String(req.body.method || "BKASH").trim().toUpperCase();
    if (!METHODS.includes(method)) {
      return res
        .status(400)
        .json({ error: "Payment method must be BKASH or CASH." });
    }

    const bkashTrxId = String(req.body.bkashTrxId || "").trim() || null;
    const notes = String(req.body.notes || "").trim() || null;
    const referenceId =
      req.body.referenceId != null && req.body.referenceId !== ""
        ? Number(req.body.referenceId)
        : null;

    if (method === "BKASH" && bkashTrxId && bkashTrxId.length < 4) {
      return res
        .status(400)
        .json({ error: "bKash Transaction ID must be at least 4 characters." });
    }

    // Rule 1: Snapshot platformFeePercent at creation time.
    const settings = await getPaymentSettings();
    const cleanAmount = roundMoney(amount);
    const feeRateSnapshot = settings.platformFeePercent;
    const platformFee = roundMoney((cleanAmount * feeRateSnapshot) / 100);
    const netAmount = roundMoney(cleanAmount - platformFee);

    const payment = await prisma.payment.create({
      data: {
        payerId,
        earnerId,
        taskType,
        taskLabel,
        referenceId: Number.isInteger(referenceId) ? referenceId : null,
        amount: cleanAmount,
        platformFee,
        netAmount,
        feeRateSnapshot,
        method,
        bkashTrxId: method === "BKASH" ? bkashTrxId : null,
        status: "PENDING",
        payerConfirmed: method === "CASH" && Boolean(req.body.markPaid),
        notes,
      },
      include: {
        payer: { select: { id: true, name: true, email: true } },
        earner: { select: { id: true, name: true, email: true } },
      },
    });

    await notify({
      userId: earnerId,
      category: "PAYMENT_NOTICE",
      title: `New payment task: ${taskLabel}`,
      message: `${req.session.user.name} created a ${method} payment task for ${cleanAmount} BDT.`,
      dedupeKey: `payment-created-earner:${payment.id}`,
      emailQueued: false,
    });

    if (payment.bkashTrxId) {
      await notifyAdmins({
        category: "PAYMENT_AUTHORIZER",
        title: `bKash payment awaiting verification (#${payment.id})`,
        message: `${req.session.user.name} submitted bKash TrxID ${payment.bkashTrxId} for ${cleanAmount} BDT.`,
        dedupeKey: `payment-submitted-admin:${payment.id}`,
        emailQueued: true,
      });
    }

    res.status(201).json({ payment });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not create payment." });
  }
});

// Personal ledger for the logged-in user (filtered by status, taskType, month).
router.get("/payments", requireLogin, async (req, res) => {
  try {
    const userId = req.session.user.id;
    const settings = await getPaymentSettings();
    const where = buildUserLedgerWhere(req, userId, false);

    const rawPayments = await prisma.payment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        payer: { select: { id: true, name: true, email: true } },
        earner: { select: { id: true, name: true, email: true } },
      },
    });

    const payments = await checkAndDecorateOverdue(
      rawPayments,
      settings.paymentUnconfirmedDays
    );

    res.json({ payments });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load your payments." });
  }
});

// Summary cards: youOwe, youAreOwed, netEarnings (plus escrowHeld).
router.get("/payments/summary", requireLogin, async (req, res) => {
  try {
    const userId = req.session.user.id;

    const [asPayer, asEarner] = await Promise.all([
      prisma.payment.findMany({ where: { payerId: userId } }),
      prisma.payment.findMany({ where: { earnerId: userId } }),
    ]);

    // You owe: PENDING tasks where you are the payer and haven't put money into escrow/settled yet.
    const youOwe = roundMoney(
      asPayer
        .filter((p) => p.status === "PENDING")
        .reduce((sum, p) => sum + p.amount, 0)
    );

    const heldInEscrow = roundMoney(
      asPayer
        .filter((p) => p.status === "HELD" || p.status === "DISPUTED")
        .reduce((sum, p) => sum + p.amount, 0)
    );

    // You are owed: net amount on active tasks where you are the earner, before release/authorization.
    const youAreOwed = roundMoney(
      asEarner
        .filter(
          (p) =>
            p.status === "PENDING" ||
            p.status === "HELD" ||
            p.status === "DISPUTED"
        )
        .reduce((sum, p) => sum + p.netAmount, 0)
    );

    // Net earnings: finalized earnings (RELEASED + AUTHORIZED, including ADJUSTMENT entries).
    const netEarnings = roundMoney(
      asEarner
        .filter((p) => p.status === "RELEASED" || p.status === "AUTHORIZED")
        .reduce((sum, p) => sum + p.netAmount, 0)
    );

    const grossEarnings = roundMoney(
      asEarner
        .filter((p) => p.status === "RELEASED" || p.status === "AUTHORIZED")
        .reduce((sum, p) => sum + p.amount, 0)
    );

    const feesDeducted = roundMoney(
      asEarner
        .filter((p) => p.status === "RELEASED" || p.status === "AUTHORIZED")
        .reduce((sum, p) => sum + p.platformFee, 0)
    );

    res.json({
      summary: {
        youOwe,
        heldInEscrow,
        youAreOwed,
        netEarnings,
        grossEarnings,
        feesDeducted,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load payment summary." });
  }
});

// Monthly statement export as Excel-friendly UTF-8 CSV.
router.get("/payments/export.csv", requireLogin, async (req, res) => {
  try {
    const userId = req.session.user.id;
    const isAdmin =
      req.session.user.role === "ADMIN" && req.query.scope === "all";
    const where = buildUserLedgerWhere(req, userId, isAdmin);

    const payments = await prisma.payment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        payer: { select: { name: true, email: true } },
        earner: { select: { name: true, email: true } },
      },
    });

    const csvCell = (val) => {
      const str = String(val == null ? "" : val);
      if (/[",\r\n]/.test(str)) {
        return '"' + str.replaceAll('"', '""') + '"';
      }
      return str;
    };

    const headers = [
      "ID",
      "Date",
      "Task Type",
      "Task Label",
      "Payer",
      "Earner",
      "Method",
      "bKash TrxID",
      "Gross Amount (BDT)",
      "Fee Rate (%)",
      "Platform Fee (BDT)",
      "Net Amount (BDT)",
      "Status",
      "Adjustment For ID",
      "Notes",
    ];

    const rows = payments.map((p) =>
      [
        p.id,
        new Date(p.createdAt).toISOString().slice(0, 10),
        p.taskType,
        p.taskLabel,
        `${p.payer.name} (${p.payer.email})`,
        `${p.earner.name} (${p.earner.email})`,
        p.method,
        p.bkashTrxId || "",
        p.amount,
        p.feeRateSnapshot,
        p.platformFee,
        p.netAmount,
        p.status,
        p.adjustmentForId || "",
        p.notes || "",
      ]
        .map(csvCell)
        .join(",")
    );

    const label = req.query.month || "all";
    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\r\n");

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="campusbazaar-payments-${label}.csv"`
    );
    res.send(csvContent);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not export CSV statement." });
  }
});

// Single payment read (strictly restricted to payer, earner, or admin).
router.get("/payments/:id", requireLogin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid payment ID." });
    }

    const payment = await prisma.payment.findUnique({
      where: { id },
      include: {
        payer: { select: { id: true, name: true, email: true } },
        earner: { select: { id: true, name: true, email: true } },
        adjustments: true,
      },
    });

    if (!payment) {
      return res.status(404).json({ error: "Payment not found." });
    }

    const user = req.session.user;
    if (
      user.role !== "ADMIN" &&
      payment.payerId !== user.id &&
      payment.earnerId !== user.id
    ) {
      return res
        .status(403)
        .json({ error: "You are not allowed to view this payment." });
    }

    res.json({ payment });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load payment." });
  }
});

// Rule 5: Prevent editing or deleting authorized/immutable entries.
router.patch("/payments/:id", requireLogin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid payment ID." });
    }

    const payment = await prisma.payment.findUnique({ where: { id } });
    if (!payment) {
      return res.status(404).json({ error: "Payment not found." });
    }

    const user = req.session.user;
    if (
      user.role !== "ADMIN" &&
      payment.payerId !== user.id &&
      payment.earnerId !== user.id
    ) {
      return res.status(403).json({ error: "Access denied." });
    }

    if (
      payment.isImmutable ||
      ["AUTHORIZED", "RELEASED", "REFUNDED"].includes(payment.status)
    ) {
      return res.status(403).json({
        error:
          "Authorized or released entries cannot be edited. Record an adjustment entry instead.",
      });
    }

    if (payment.status !== "PENDING" || payment.payerId !== user.id) {
      return res.status(400).json({
        error: "Only pending payments can be updated by the payer.",
      });
    }

    const notes =
      req.body.notes !== undefined
        ? String(req.body.notes || "").trim() || null
        : payment.notes;

    const updated = await prisma.payment.update({
      where: { id },
      data: { notes },
    });

    res.json({ payment: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not update payment." });
  }
});

router.delete("/payments/:id", requireLogin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid payment ID." });
    }

    const payment = await prisma.payment.findUnique({ where: { id } });
    if (!payment) {
      return res.status(404).json({ error: "Payment not found." });
    }

    return res.status(403).json({
      error:
        "Ledger entries cannot be deleted. Use an admin adjustment or refund instead.",
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not delete payment." });
  }
});

// Payer submits bKash TrxID or marks Cash paid.
router.post("/payments/:id/submit", requireLogin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid payment ID." });
    }

    const payment = await prisma.payment.findUnique({ where: { id } });
    if (!payment) {
      return res.status(404).json({ error: "Payment not found." });
    }

    if (payment.payerId !== req.session.user.id) {
      return res
        .status(403)
        .json({ error: "Only the payer can submit payment details." });
    }

    if (payment.isImmutable || payment.status !== "PENDING") {
      return res
        .status(400)
        .json({ error: "Only pending payments can be submitted." });
    }

    const method = String(req.body.method || payment.method)
      .trim()
      .toUpperCase();
    if (!METHODS.includes(method)) {
      return res
        .status(400)
        .json({ error: "Payment method must be BKASH or CASH." });
    }

    if (method === "BKASH") {
      const bkashTrxId = String(req.body.bkashTrxId || "").trim();
      if (bkashTrxId.length < 4 || bkashTrxId.length > 40) {
        return res.status(400).json({
          error: "Enter a valid bKash Transaction ID (4 to 40 characters).",
        });
      }

      const updated = await prisma.payment.update({
        where: { id },
        data: { method: "BKASH", bkashTrxId },
      });

      await notifyAdmins({
        category: "PAYMENT_AUTHORIZER",
        title: `bKash payment awaiting verification (#${id})`,
        message: `${req.session.user.name} submitted bKash TrxID ${bkashTrxId} for ${payment.amount} BDT.`,
        dedupeKey: `payment-submitted-admin:${id}:${bkashTrxId}`,
        emailQueued: true,
      });

      return res.json({ payment: updated });
    }

    // CASH flow: payer marks Paid.
    const updated = await prisma.payment.update({
      where: { id },
      data: { method: "CASH", bkashTrxId: null, payerConfirmed: true },
    });

    await notify({
      userId: payment.earnerId,
      category: "PAYMENT_NOTICE",
      title: `Cash marked paid (#${id})`,
      message: `${req.session.user.name} marked ${payment.amount} BDT cash as paid for "${payment.taskLabel}". Confirm once received.`,
      dedupeKey: `payment-cash-paid:${id}`,
      emailQueued: true,
    });

    res.json({ payment: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not submit payment." });
  }
});

// Cash flow: earner confirms cash received.
router.post("/payments/:id/confirm-received", requireLogin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid payment ID." });
    }

    const payment = await prisma.payment.findUnique({ where: { id } });
    if (!payment) {
      return res.status(404).json({ error: "Payment not found." });
    }

    if (payment.earnerId !== req.session.user.id) {
      return res
        .status(403)
        .json({ error: "Only the earner can confirm cash received." });
    }

    if (payment.method !== "CASH") {
      return res
        .status(400)
        .json({ error: "Confirm-received is only for cash payments." });
    }

    if (payment.isImmutable || payment.status !== "PENDING") {
      return res
        .status(400)
        .json({ error: "This cash payment has already been processed." });
    }

    if (!payment.payerConfirmed) {
      return res
        .status(400)
        .json({ error: "The payer must mark cash paid first." });
    }

    const updated = await prisma.payment.update({
      where: { id },
      data: { earnerConfirmed: true },
    });

    await notifyAdmins({
      category: "PAYMENT_AUTHORIZER",
      title: `Cash payment ready for verification (#${id})`,
      message: `Both students confirmed ${payment.amount} BDT cash for "${payment.taskLabel}".`,
      dedupeKey: `payment-cash-ready-admin:${id}`,
      emailQueued: true,
    });

    res.json({ payment: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not confirm cash receipt." });
  }
});

// bKash flow: payer or earner confirms task completion while payment is HELD.
router.post(
  "/payments/:id/confirm-completion",
  requireLogin,
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid payment ID." });
      }

      const payment = await prisma.payment.findUnique({ where: { id } });
      if (!payment) {
        return res.status(404).json({ error: "Payment not found." });
      }

      const userId = req.session.user.id;
      const isPayer = payment.payerId === userId;
      const isEarner = payment.earnerId === userId;

      if (!isPayer && !isEarner) {
        return res.status(403).json({
          error: "Only the payer or earner can confirm task completion.",
        });
      }

      if (payment.status !== "HELD") {
        return res.status(400).json({
          error: "Task completion can only be confirmed after payment is Held.",
        });
      }

      const data = isPayer
        ? { payerConfirmed: true }
        : { earnerConfirmed: true };

      const updated = await prisma.payment.update({
        where: { id },
        data,
      });

      if (updated.payerConfirmed && updated.earnerConfirmed) {
        await notifyAdmins({
          category: "PAYMENT_AUTHORIZER",
          title: `Payment ready to release (#${id})`,
          message: `Both students confirmed completion for "${payment.taskLabel}" (${payment.netAmount} BDT net).`,
          dedupeKey: `payment-ready-release:${id}`,
          emailQueued: true,
        });
      }

      res.json({ payment: updated });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Could not confirm completion." });
    }
  }
);

// Payer or earner opens a dispute on a HELD (or submitted PENDING) payment.
router.post("/payments/:id/dispute", requireLogin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid payment ID." });
    }

    const payment = await prisma.payment.findUnique({ where: { id } });
    if (!payment) {
      return res.status(404).json({ error: "Payment not found." });
    }

    const userId = req.session.user.id;
    if (payment.payerId !== userId && payment.earnerId !== userId) {
      return res
        .status(403)
        .json({ error: "Only the payer or earner can dispute this payment." });
    }

    if (
      payment.isImmutable ||
      (payment.status !== "HELD" && payment.status !== "PENDING")
    ) {
      return res.status(400).json({
        error: "Only active held or pending payments can be disputed.",
      });
    }

    const reason = String(req.body.reason || "").trim();
    const noteLine = reason
      ? `[Disputed by ${req.session.user.name}]: ${reason}`
      : `[Disputed by ${req.session.user.name}]`;
    const combinedNotes = payment.notes
      ? `${payment.notes} | ${noteLine}`
      : noteLine;

    const updated = await prisma.payment.update({
      where: { id },
      data: { status: "DISPUTED", notes: combinedNotes },
    });

    await notifyAdmins({
      category: "PAYMENT_AUTHORIZER",
      title: `Payment disputed (#${id})`,
      message: `${req.session.user.name} disputed "${payment.taskLabel}" (${payment.amount} BDT).`,
      dedupeKey: `payment-disputed:${id}`,
      emailQueued: true,
    });

    res.json({ payment: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not open payment dispute." });
  }
});

// ---------- Admin Authorizer API ----------

// Queue of payments waiting for authorizer action + recent finalized entries.
router.get("/admin/payments/queue", requireAdmin, async (req, res) => {
  try {
    const settings = await getPaymentSettings();
    const includeHistory = req.query.includeHistory === "true";

    const where = includeHistory
      ? {}
      : { status: { in: ["PENDING", "HELD", "DISPUTED"] } };

    const rawQueue = await prisma.payment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        payer: { select: { id: true, name: true, email: true } },
        earner: { select: { id: true, name: true, email: true } },
      },
    });

    const queue = await checkAndDecorateOverdue(
      rawQueue,
      settings.paymentUnconfirmedDays
    );

    res.json({ queue });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load authorizer queue." });
  }
});

// Authorizer verifies payment:
// - BKASH PENDING (with bkashTrxId) -> HELD
// - CASH PENDING (both payerConfirmed & earnerConfirmed) -> AUTHORIZED (immutable)
router.post("/admin/payments/:id/authorize", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid payment ID." });
    }

    const payment = await prisma.payment.findUnique({ where: { id } });
    if (!payment) {
      return res.status(404).json({ error: "Payment not found." });
    }

    if (payment.status !== "PENDING") {
      return res
        .status(400)
        .json({ error: "Only pending payments can be authorized." });
    }

    if (payment.method === "BKASH") {
      if (!payment.bkashTrxId) {
        return res.status(400).json({
          error: "Payer has not submitted a bKash Transaction ID yet.",
        });
      }

      const updated = await prisma.payment.update({
        where: { id },
        data: { status: "HELD", authorizerVerified: true },
      });

      await Promise.all([
        notify({
          userId: payment.payerId,
          category: "PAYMENT_RECEIPT",
          title: `Payment held: BDT ${payment.amount}`,
          message: `The admin verified your bKash payment (${payment.bkashTrxId}) for "${payment.taskLabel}".`,
          dedupeKey: `payment-held-payer:${id}`,
          emailQueued: true,
        }),
        notify({
          userId: payment.earnerId,
          category: "PAYMENT_NOTICE",
          title: `Funds held in escrow: BDT ${payment.amount}`,
          message: `Admin verified payment for "${payment.taskLabel}". Complete the task and confirm completion to receive ${payment.netAmount} BDT net.`,
          dedupeKey: `payment-held-earner:${id}`,
          emailQueued: true,
        }),
      ]);

      return res.json({ payment: updated });
    }

    // CASH verification
    if (!payment.payerConfirmed || !payment.earnerConfirmed) {
      return res.status(400).json({
        error:
          "Both payer (Paid) and earner (Received) must confirm a cash payment first.",
      });
    }

    const updated = await prisma.payment.update({
      where: { id },
      data: {
        status: "AUTHORIZED",
        authorizerVerified: true,
        isImmutable: true,
      },
    });

    await Promise.all([
      notify({
        userId: payment.payerId,
        category: "PAYMENT_RECEIPT",
        title: `Cash payment authorized: BDT ${payment.amount}`,
        message: `Admin verified your cash payment for "${payment.taskLabel}".`,
        dedupeKey: `payment-cash-auth-payer:${id}`,
        emailQueued: true,
      }),
      notify({
        userId: payment.earnerId,
        category: "PAYMENT_NOTICE",
        title: `Cash payment authorized: BDT ${payment.netAmount} net`,
        message: `Admin recorded and verified "${payment.taskLabel}".`,
        dedupeKey: `payment-cash-auth-earner:${id}`,
        emailQueued: true,
      }),
    ]);

    res.json({ payment: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not authorize payment." });
  }
});

// Release netAmount to earner. For HELD payments, BOTH students must have confirmed completion.
router.post("/admin/payments/:id/release", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid payment ID." });
    }

    const payment = await prisma.payment.findUnique({ where: { id } });
    if (!payment) {
      return res.status(404).json({ error: "Payment not found." });
    }

    if (payment.status !== "HELD" && payment.status !== "DISPUTED") {
      return res.status(400).json({
        error: "Only Held or Disputed payments can be released.",
      });
    }

    if (
      payment.status === "HELD" &&
      (!payment.payerConfirmed || !payment.earnerConfirmed)
    ) {
      return res.status(400).json({
        error:
          "Both payer and earner must confirm completion before releasing payment.",
      });
    }

    const updated = await prisma.payment.update({
      where: { id },
      data: {
        status: "RELEASED",
        authorizerVerified: true,
        isImmutable: true,
      },
    });

    await Promise.all([
      notify({
        userId: payment.payerId,
        category: "PAYMENT_RECEIPT",
        title: `Payment released: BDT ${payment.amount}`,
        message: `Escrow for "${payment.taskLabel}" has been released to the earner.`,
        dedupeKey: `payment-released-payer:${id}`,
        emailQueued: true,
      }),
      notify({
        userId: payment.earnerId,
        category: "PAYMENT_NOTICE",
        title: `Payout released: BDT ${payment.netAmount}`,
        message: `Admin released ${payment.netAmount} BDT (after ${payment.platformFee} BDT platform fee) for "${payment.taskLabel}".`,
        dedupeKey: `payment-released-earner:${id}`,
        emailQueued: true,
      }),
    ]);

    res.json({ payment: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not release payment." });
  }
});

// Refund payment in full to payer.
router.post("/admin/payments/:id/refund", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid payment ID." });
    }

    const payment = await prisma.payment.findUnique({ where: { id } });
    if (!payment) {
      return res.status(404).json({ error: "Payment not found." });
    }

    if (
      payment.isImmutable ||
      !["HELD", "DISPUTED", "PENDING"].includes(payment.status)
    ) {
      return res
        .status(400)
        .json({ error: "This payment cannot be refunded directly." });
    }

    const updated = await prisma.payment.update({
      where: { id },
      data: {
        status: "REFUNDED",
        authorizerVerified: true,
        isImmutable: true,
      },
    });

    await Promise.all([
      notify({
        userId: payment.payerId,
        category: "PAYMENT_RECEIPT",
        title: `Payment refunded: BDT ${payment.amount}`,
        message: `Your payment for "${payment.taskLabel}" was refunded by the admin.`,
        dedupeKey: `payment-refunded-payer:${id}`,
        emailQueued: true,
      }),
      notify({
        userId: payment.earnerId,
        category: "PAYMENT_NOTICE",
        title: `Payment refunded: ${payment.taskLabel}`,
        message: `Payment #${id} (${payment.amount} BDT) was refunded to the payer.`,
        dedupeKey: `payment-refunded-earner:${id}`,
        emailQueued: true,
      }),
    ]);

    res.json({ payment: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not refund payment." });
  }
});

// Rule 3: Split a disputed/held payment (default 50/50) and record a negative
// ADJUSTMENT row linked via adjustmentForId.
router.post("/admin/payments/:id/split", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid payment ID." });
    }

    const earnerPercent =
      req.body.earnerPercent != null ? Number(req.body.earnerPercent) : 50;
    if (
      !Number.isFinite(earnerPercent) ||
      earnerPercent <= 0 ||
      earnerPercent >= 100
    ) {
      return res
        .status(400)
        .json({ error: "Earner split percentage must be between 1 and 99." });
    }

    const payment = await prisma.payment.findUnique({ where: { id } });
    if (!payment) {
      return res.status(404).json({ error: "Payment not found." });
    }

    if (
      payment.isImmutable ||
      (payment.status !== "DISPUTED" && payment.status !== "HELD")
    ) {
      return res
        .status(400)
        .json({ error: "Only Held or Disputed payments can be split." });
    }

    const payerRefundRatio = (100 - earnerPercent) / 100;
    const adjGross = -roundMoney(payment.amount * payerRefundRatio);
    const adjFee = -roundMoney(payment.platformFee * payerRefundRatio);
    const adjNet = roundMoney(adjGross - adjFee);

    const [released, adjustment] = await prisma.$transaction([
      prisma.payment.update({
        where: { id },
        data: {
          status: "RELEASED",
          authorizerVerified: true,
          isImmutable: true,
          notes:
            (payment.notes ? payment.notes + " | " : "") +
            `Split ${earnerPercent}% earner / ${100 - earnerPercent}% payer`,
        },
      }),
      prisma.payment.create({
        data: {
          payerId: payment.payerId,
          earnerId: payment.earnerId,
          taskType: "ADJUSTMENT",
          taskLabel: `Split refund (${100 - earnerPercent}%) for #${payment.id}: ${payment.taskLabel}`,
          referenceId: payment.referenceId,
          amount: adjGross,
          platformFee: adjFee,
          netAmount: adjNet,
          feeRateSnapshot: payment.feeRateSnapshot,
          method: payment.method,
          status: "AUTHORIZED",
          payerConfirmed: true,
          earnerConfirmed: true,
          authorizerVerified: true,
          isImmutable: true,
          adjustmentForId: payment.id,
          notes: `Split adjustment for payment #${payment.id}`,
        },
      }),
    ]);

    const earnerKept = roundMoney(payment.netAmount + adjNet);
    const payerRefunded = Math.abs(adjGross);

    await Promise.all([
      notify({
        userId: payment.payerId,
        category: "PAYMENT_RECEIPT",
        title: `Split settlement (#${id}): BDT ${payerRefunded} refunded`,
        message: `Admin split "${payment.taskLabel}" (${100 - earnerPercent}% refunded to you, ${earnerPercent}% released to earner).`,
        dedupeKey: `payment-split-payer:${id}`,
        emailQueued: true,
      }),
      notify({
        userId: payment.earnerId,
        category: "PAYMENT_NOTICE",
        title: `Split payout (#${id}): BDT ${earnerKept} net`,
        message: `Admin split "${payment.taskLabel}" (${earnerPercent}% released to you net of fee).`,
        dedupeKey: `payment-split-earner:${id}`,
        emailQueued: true,
      }),
    ]);

    res.json({ payment: released, adjustment });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not split payment." });
  }
});

// Rule 5: Create a standalone adjustment entry linked to an immutable payment.
router.post("/admin/payments/:id/adjust", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid payment ID." });
    }

    const amount = Number(req.body.amount);
    const reason = String(req.body.reason || "").trim();

    if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 500000) {
      return res.status(400).json({
        error: "Adjustment amount must be a non-zero number (e.g. -100 or 50).",
      });
    }

    if (reason.length < 3 || reason.length > 200) {
      return res
        .status(400)
        .json({ error: "Adjustment reason must be 3 to 200 characters." });
    }

    const original = await prisma.payment.findUnique({ where: { id } });
    if (!original) {
      return res.status(404).json({ error: "Original payment not found." });
    }

    const cleanAmount = roundMoney(amount);
    const fee = roundMoney((cleanAmount * original.feeRateSnapshot) / 100);
    const net = roundMoney(cleanAmount - fee);

    const adjustment = await prisma.payment.create({
      data: {
        payerId: original.payerId,
        earnerId: original.earnerId,
        taskType: "ADJUSTMENT",
        taskLabel: `Adjustment for #${original.id}: ${reason}`,
        referenceId: original.referenceId,
        amount: cleanAmount,
        platformFee: fee,
        netAmount: net,
        feeRateSnapshot: original.feeRateSnapshot,
        method: original.method,
        status: "AUTHORIZED",
        payerConfirmed: true,
        earnerConfirmed: true,
        authorizerVerified: true,
        isImmutable: true,
        adjustmentForId: original.id,
        notes: reason,
      },
    });

    res.status(201).json({ adjustment });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not create adjustment entry." });
  }
});

module.exports = router;
