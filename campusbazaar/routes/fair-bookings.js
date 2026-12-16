// Fair setup and stall booking calendar.
// Admin creates fairs, approves club representatives, and approves/rejects
// stall applications (or lets the system allocate by priority). Approved
// applications create live FairStall rows that the leaderboard can use.

const express = require("express");
const { Prisma } = require("@prisma/client");
const prisma = require("../db");

const router = express.Router();

function requireAuth(req, res, next) {
  if (!req.session?.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session?.user) {
    return res.status(401).json({ error: "Please log in first." });
  }
  if (req.session.user.role !== "ADMIN") {
    return res.status(403).json({ error: "Only the admin can do this." });
  }
  next();
}

function parseFairDate(value) {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
    const d = new Date(String(value) + "T00:00:00.000Z");
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function dayRange(date) {
  const d = new Date(date);
  const start = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

function todayStartUtc() {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

function formatFairDate(date) {
  return new Date(date).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

async function notifyUser(user, subject, body) {
  await prisma.notificationLog.create({
    data: { userId: user.id, emailTo: user.email, subject, body },
  });
}

function fairSummary(fair) {
  const applications = fair.applications || [];
  const approvedStalls = applications
    .filter((app) => app.status === "APPROVED")
    .reduce((sum, app) => sum + app.requestedStalls, 0);
  const pendingCount = applications.filter(
    (app) => app.status === "PENDING",
  ).length;
  return {
    id: fair.id,
    name: fair.name,
    date: fair.date,
    location: fair.location,
    totalStalls: fair.totalStalls,
    perClubLimit: fair.perClubLimit,
    approvedStalls,
    remainingStalls: Math.max(0, fair.totalStalls - approvedStalls),
    pendingCount,
    createdAt: fair.createdAt,
  };
}

async function findOverlappingApplication(
  client,
  { fairId, fairDate, repId, clubName },
) {
  const { start, end } = dayRange(fairDate);
  return client.stallApplication.findFirst({
    where: {
      fairId: { not: fairId },
      status: { in: ["PENDING", "APPROVED"] },
      fair: { date: { gte: start, lt: end } },
      OR: [
        { repId },
        { clubName: { equals: clubName, mode: "insensitive" } },
      ],
    },
    include: { fair: { select: { name: true, date: true } } },
  });
}

async function earlierApprovedStalls(client, clubName, fairDate) {
  const { start } = dayRange(fairDate);
  const result = await client.stallApplication.aggregate({
    where: {
      clubName: { equals: clubName, mode: "insensitive" },
      status: "APPROVED",
      fair: { date: { lt: start } },
    },
    _sum: { requestedStalls: true },
  });
  return result._sum.requestedStalls || 0;
}

// When an earlier fair gets a new approved stall count, keep the pending
// applications for later fairs in sync for display and priority ordering.
async function refreshPendingPriorStalls(clubName) {
  const pendingApps = await prisma.stallApplication.findMany({
    where: {
      clubName: { equals: clubName, mode: "insensitive" },
      status: "PENDING",
    },
    include: { fair: { select: { date: true } } },
  });

  for (const pendingApp of pendingApps) {
    const priorStalls = await earlierApprovedStalls(
      prisma,
      pendingApp.clubName,
      pendingApp.fair.date,
    );
    if (priorStalls !== pendingApp.priorStalls) {
      await prisma.stallApplication.update({
        where: { id: pendingApp.id },
        data: { priorStalls },
      });
    }
  }
}

async function checkApprovalCapacity(client, app, fair) {
  if (app.requestedStalls > fair.perClubLimit) {
    return `This club requested more than the per-club limit of ${fair.perClubLimit}.`;
  }

  const fairAgg = await client.stallApplication.aggregate({
    where: { fairId: fair.id, status: "APPROVED" },
    _sum: { requestedStalls: true },
  });
  const clubAgg = await client.stallApplication.aggregate({
    where: {
      fairId: fair.id,
      status: "APPROVED",
      clubName: { equals: app.clubName, mode: "insensitive" },
    },
    _sum: { requestedStalls: true },
  });

  const fairUsed = fairAgg._sum.requestedStalls || 0;
  const clubUsed = clubAgg._sum.requestedStalls || 0;

  if (fairUsed + app.requestedStalls > fair.totalStalls) {
    return "Not enough stalls left at this fair.";
  }
  if (clubUsed + app.requestedStalls > fair.perClubLimit) {
    return `This club already has ${clubUsed} approved stall(s); the per-club limit is ${fair.perClubLimit}.`;
  }

  const { start, end } = dayRange(fair.date);
  const overlap = await client.stallApplication.findFirst({
    where: {
      fairId: { not: fair.id },
      status: "APPROVED",
      fair: { date: { gte: start, lt: end } },
      OR: [
        { repId: app.repId },
        { clubName: { equals: app.clubName, mode: "insensitive" } },
      ],
    },
    include: { fair: { select: { name: true } } },
  });
  if (overlap) {
    return `Overlapping booking with ${overlap.fair.name} on the same date.`;
  }

  return null;
}

function approvalError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function approveApplication(app, fair, note) {
  const stallCodes = [];
  for (let i = 1; i <= app.requestedStalls; i++) {
    stallCodes.push(`F${fair.id}-A${app.id}-${i}`);
  }

  let updated = null;
  for (let attempt = 0; attempt < 3 && !updated; attempt++) {
    try {
      updated = await prisma.$transaction(
        async (tx) => {
          const fresh = await tx.stallApplication.findUnique({
            where: { id: app.id },
          });
          if (!fresh || fresh.status !== "PENDING") {
            throw approvalError("This application has already been decided.", 409);
          }

          const capacityError = await checkApprovalCapacity(tx, fresh, fair);
          if (capacityError) throw approvalError(capacityError, 400);

          const decided = await tx.stallApplication.update({
            where: { id: fresh.id },
            data: {
              status: "APPROVED",
              decisionNote: note || "Approved by admin.",
              decidedAt: new Date(),
            },
          });

          await tx.fairStall.createMany({
            data: stallCodes.map((stallCode) => ({
              fairName: fair.name,
              clubName: fresh.clubName,
              stallCode,
              repId: fresh.repId,
              fairId: fair.id,
              applicationId: fresh.id,
              status: "ACTIVE",
            })),
          });

          return decided;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error.code === "P2034" && attempt < 2) continue;
      throw error;
    }
  }

  await refreshPendingPriorStalls(app.clubName);

  await notifyUser(
    app.rep,
    "CampusBazaar: Stall application approved",
    `Hello ${app.rep.name},\n\nYour application for ${app.requestedStalls} stall(s) at ${fair.name} on ${formatFairDate(fair.date)} at ${fair.location} was approved.\n\nYour stall code(s): ${stallCodes.join(", ")}\n\nYou can now use the Fair leaderboard page to record sales.`,
  );

  return { application: updated, stallCodes };
}

async function rejectApplication(app, fair, note) {
  const reason = note || "Rejected by admin.";
  const changed = await prisma.stallApplication.updateMany({
    where: { id: app.id, status: "PENDING" },
    data: {
      status: "REJECTED",
      decisionNote: reason,
      decidedAt: new Date(),
    },
  });
  if (changed.count === 0) {
    throw approvalError("This application has already been decided.", 409);
  }

  const updated = await prisma.stallApplication.findUnique({
    where: { id: app.id },
  });

  await notifyUser(
    app.rep,
    "CampusBazaar: Stall application rejected",
    `Hello ${app.rep.name},\n\nYour application for ${app.requestedStalls} stall(s) at ${fair.name} on ${formatFairDate(fair.date)} was rejected.\n\nReason: ${reason}`,
  );

  return updated;
}

// ---------- Calendar / fairs ----------

// Public list of fairs with capacity counts. If logged in, includes own application.
router.get("/", async (req, res) => {
  try {
    const userId = req.session?.user?.id || null;
    const fairs = await prisma.fair.findMany({
      orderBy: { date: "asc" },
      include: {
        applications: {
          select: { repId: true, status: true, requestedStalls: true },
        },
      },
    });

    const result = fairs.map((fair) => {
      const summary = fairSummary(fair);
      const mine = userId
        ? fair.applications.find((app) => app.repId === userId)
        : null;
      return { ...summary, myApplication: mine || null };
    });

    res.json({ fairs: result });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load fairs." });
  }
});

// My stall applications.
router.get("/applications/mine", requireAuth, async (req, res) => {
  try {
    const applications = await prisma.stallApplication.findMany({
      where: { repId: req.session.user.id },
      orderBy: { createdAt: "desc" },
      include: {
        fair: {
          select: {
            id: true,
            name: true,
            date: true,
            location: true,
            totalStalls: true,
            perClubLimit: true,
          },
        },
        stalls: { select: { id: true, stallCode: true, status: true } },
      },
    });
    res.json({ applications });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load your applications." });
  }
});

// My stall application notifications.
router.get("/notifications/mine", requireAuth, async (req, res) => {
  try {
    const notifications = await prisma.notificationLog.findMany({
      where: {
        userId: req.session.user.id,
        subject: { startsWith: "CampusBazaar: Stall", mode: "insensitive" },
      },
      orderBy: { sentAt: "desc" },
      take: 20,
    });
    res.json({ notifications });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load notifications." });
  }
});

// Admin creates a fair: date, location, number of stalls, per-club stall limit.
router.post("/", requireAdmin, async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const location = String(req.body.location || "").trim();
    const date = parseFairDate(req.body.date);
    const totalStalls = Number(req.body.totalStalls);
    const perClubLimit = Number(req.body.perClubLimit);

    if (name.length < 2 || name.length > 100) {
      return res
        .status(400)
        .json({ error: "Fair name must be 2 to 100 characters." });
    }
    if (location.length < 2 || location.length > 100) {
      return res
        .status(400)
        .json({ error: "Location must be 2 to 100 characters." });
    }
    if (!date) {
      return res.status(400).json({ error: "Enter a valid fair date." });
    }
    if (date < todayStartUtc()) {
      return res
        .status(400)
        .json({ error: "Fair date cannot be in the past." });
    }
    if (
      !Number.isInteger(totalStalls) ||
      totalStalls < 1 ||
      totalStalls > 500
    ) {
      return res
        .status(400)
        .json({ error: "Number of stalls must be a whole number from 1 to 500." });
    }
    if (
      !Number.isInteger(perClubLimit) ||
      perClubLimit < 1 ||
      perClubLimit > totalStalls
    ) {
      return res.status(400).json({
        error: "Per-club stall limit must be between 1 and the number of stalls.",
      });
    }

    const fair = await prisma.fair.create({
      data: {
        name,
        date,
        location,
        totalStalls,
        perClubLimit,
        createdById: req.session.user.id,
      },
    });

    res.status(201).json({ fair: { ...fair, applications: [] } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not create the fair." });
  }
});

// Fair details. Admin sees all applications; a representative sees their own.
router.get("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid fair id." });
    }

    const fair = await prisma.fair.findUnique({
      where: { id },
      include: {
        createdBy: { select: { id: true, name: true } },
        applications: {
          orderBy: [{ priorStalls: "asc" }, { createdAt: "asc" }],
          include: {
            rep: { select: { id: true, name: true, email: true } },
            stalls: { select: { id: true, stallCode: true, status: true } },
          },
        },
        stalls: {
          select: { id: true, stallCode: true, clubName: true, status: true },
        },
      },
    });

    if (!fair) return res.status(404).json({ error: "Fair not found." });

    const userId = req.session?.user?.id || null;
    const isAdmin = req.session?.user?.role === "ADMIN";
    const myApplication = fair.applications.find(
      (app) => app.repId === userId,
    );

    const summary = fairSummary(fair);
    res.json({
      fair: {
        ...summary,
        createdBy: fair.createdBy,
        stalls: fair.stalls,
        applications: isAdmin ? fair.applications : [],
      },
      myApplication: myApplication || null,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not load fair details." });
  }
});

// An approved club representative applies for stalls at a fair.
router.post("/:id/applications", requireAuth, async (req, res) => {
  try {
    const fairId = Number(req.params.id);
    if (!Number.isInteger(fairId) || fairId <= 0) {
      return res.status(400).json({ error: "Invalid fair id." });
    }

    const rep = await prisma.user.findUnique({
      where: { id: req.session.user.id },
    });
    if (!rep || !rep.clubRepApproved || !rep.clubName) {
      return res.status(403).json({
        error:
          "Only approved club representatives can apply. Ask the admin to approve your club representative account first.",
      });
    }

    const fair = await prisma.fair.findUnique({ where: { id: fairId } });
    if (!fair) return res.status(404).json({ error: "Fair not found." });
    if (fair.date < todayStartUtc()) {
      return res
        .status(400)
        .json({ error: "This fair date has already passed." });
    }

    const requestedStalls = Number(req.body.requestedStalls ?? 1);
    if (!Number.isInteger(requestedStalls) || requestedStalls < 1) {
      return res
        .status(400)
        .json({ error: "Requested stalls must be a whole number of at least 1." });
    }
    if (requestedStalls > fair.perClubLimit) {
      return res.status(400).json({
        error: `This fair allows at most ${fair.perClubLimit} stall(s) per club.`,
      });
    }

    let application = null;
    for (let attempt = 0; attempt < 3 && !application; attempt++) {
      try {
        application = await prisma.$transaction(
          async (tx) => {
            const existing = await tx.stallApplication.findFirst({
              where: {
                fairId,
                clubName: { equals: rep.clubName, mode: "insensitive" },
              },
            });
            if (existing) {
              throw approvalError("Your club already applied for this fair.", 409);
            }

            const overlap = await findOverlappingApplication(tx, {
              fairId,
              fairDate: fair.date,
              repId: rep.id,
              clubName: rep.clubName,
            });
            if (overlap) {
              throw approvalError(
                `Overlapping booking: your club or representative already has an application for ${overlap.fair.name} on the same date.`,
                409,
              );
            }

            const priorStalls = await earlierApprovedStalls(
              tx,
              rep.clubName,
              fair.date,
            );

            return tx.stallApplication.create({
              data: {
                fairId,
                clubName: rep.clubName,
                repId: rep.id,
                requestedStalls,
                priorStalls,
                status: "PENDING",
              },
              include: {
                fair: { select: { name: true, date: true, location: true } },
              },
            });
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch (error) {
        if (error.code === "P2034" && attempt < 2) continue;
        throw error;
      }
    }

    res.status(201).json({ application });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    if (error.code === "P2002") {
      return res
        .status(409)
        .json({ error: "You already applied for this fair." });
    }
    if (error.code === "P2034") {
      return res
        .status(409)
        .json({ error: "Another booking changed at the same time. Please try again." });
    }
    console.error(error);
    res.status(500).json({ error: "Could not submit stall application." });
  }
});

// Admin approves one pending application.
router.patch("/applications/:id/approve", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const app = await prisma.stallApplication.findUnique({
      where: { id },
      include: { fair: true, rep: true },
    });
    if (!app) return res.status(404).json({ error: "Application not found." });
    if (app.status !== "PENDING") {
      return res
        .status(400)
        .json({ error: "This application has already been decided." });
    }

    const result = await approveApplication(
      app,
      app.fair,
      String(req.body.note || "").trim().slice(0, 500) || null,
    );
    res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error(error);
    res.status(500).json({ error: "Could not approve application." });
  }
});

// Admin rejects one pending application.
router.patch("/applications/:id/reject", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const app = await prisma.stallApplication.findUnique({
      where: { id },
      include: { fair: true, rep: true },
    });
    if (!app) return res.status(404).json({ error: "Application not found." });
    if (app.status !== "PENDING") {
      return res
        .status(400)
        .json({ error: "This application has already been decided." });
    }

    const updated = await rejectApplication(
      app,
      app.fair,
      String(req.body.note || "").trim().slice(0, 500) || null,
    );
    res.json({ application: updated });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error(error);
    res.status(500).json({ error: "Could not reject application." });
  }
});

// Admin lets the system allocate all pending applications by priority:
// clubs with fewer stalls in earlier fairs go first.
router.post("/:id/auto-allocate", requireAdmin, async (req, res) => {
  try {
    const fairId = Number(req.params.id);
    const fair = await prisma.fair.findUnique({ where: { id: fairId } });
    if (!fair) return res.status(404).json({ error: "Fair not found." });

    const apps = await prisma.stallApplication.findMany({
      where: { fairId, status: "PENDING" },
      include: { rep: true },
    });

    // Calculate earlier-fair stalls fresh so a club's priority still reflects
    // approvals that happen after this application was first submitted.
    const priorById = new Map();
    for (const app of apps) {
      priorById.set(
        app.id,
        await earlierApprovedStalls(prisma, app.clubName, fair.date),
      );
    }
    apps.sort((a, b) => {
      const byPrior = priorById.get(a.id) - priorById.get(b.id);
      if (byPrior !== 0) return byPrior;
      const byCreated = new Date(a.createdAt) - new Date(b.createdAt);
      if (byCreated !== 0) return byCreated;
      return a.id - b.id;
    });

    const approvedAgg = await prisma.stallApplication.findMany({
      where: { fairId, status: "APPROVED" },
      select: { clubName: true, requestedStalls: true },
    });

    let fairUsed = approvedAgg.reduce((sum, app) => sum + app.requestedStalls, 0);
    const clubUsed = new Map();
    for (const app of approvedAgg) {
      const key = app.clubName.toLowerCase();
      clubUsed.set(key, (clubUsed.get(key) || 0) + app.requestedStalls);
    }

    const results = [];
    async function recordAlreadyDecided(app, reason) {
      const current = await prisma.stallApplication.findUnique({
        where: { id: app.id },
        select: { status: true },
      });
      results.push({
        applicationId: app.id,
        clubName: app.clubName,
        status: current ? current.status : "ALREADY_DECIDED",
        reason,
      });
    }

    async function rejectForAllocation(app, reason) {
      try {
        const updated = await rejectApplication(app, fair, reason);
        results.push({
          applicationId: app.id,
          clubName: app.clubName,
          status: updated.status,
          reason,
        });
      } catch (error) {
        if (error.status === 409) {
          await recordAlreadyDecided(app, error.message);
          return;
        }
        throw error;
      }
    }

    for (const app of apps) {
      const key = app.clubName.toLowerCase();
      const usedByClub = clubUsed.get(key) || 0;
      const priorStalls = priorById.get(app.id);

      if (priorStalls !== app.priorStalls) {
        await prisma.stallApplication.update({
          where: { id: app.id },
          data: { priorStalls },
        });
        app.priorStalls = priorStalls;
      }

      let rejection = null;
      if (app.requestedStalls > fair.perClubLimit) {
        rejection = `Requested ${app.requestedStalls} stalls, above the per-club limit of ${fair.perClubLimit}.`;
      } else if (fairUsed + app.requestedStalls > fair.totalStalls) {
        rejection = "No stalls remaining after higher-priority applications.";
      } else if (usedByClub + app.requestedStalls > fair.perClubLimit) {
        rejection = `Per-club limit reached (${fair.perClubLimit} stalls).`;
      }

      if (rejection) {
        await rejectForAllocation(app, rejection);
        continue;
      }

      let result;
      try {
        result = await approveApplication(
          app,
          fair,
          `Auto-allocated by priority (earlier stalls: ${priorStalls}).`,
        );
      } catch (error) {
        if (error.status === 409) {
          await recordAlreadyDecided(app, error.message);
          continue;
        }
        if (error.status === 400) {
          await rejectForAllocation(app, error.message);
          continue;
        }
        throw error;
      }

      fairUsed += app.requestedStalls;
      clubUsed.set(key, usedByClub + app.requestedStalls);
      results.push({
        applicationId: app.id,
        clubName: app.clubName,
        status: result.application.status,
        stallCodes: result.stallCodes,
      });
    }

    res.json({
      fairId,
      approved: results.filter((item) => item.status === "APPROVED").length,
      rejected: results.filter((item) => item.status === "REJECTED").length,
      results,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Could not auto-allocate stalls." });
  }
});

module.exports = router;
