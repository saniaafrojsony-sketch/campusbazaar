const express = require("express");
const prisma = require("../db");

const router = express.Router();

function roundMoney(v) {
  return Math.round(Number(v) * 100) / 100;
}

function normalizeTitle(str) {
  return String(str || "").trim().toLowerCase();
}

function requireAuth(req, res, next) {
  if (!req.session?.user?.id) {
    return res.status(401).json({ error: "Please log in first." });
  }
  next();
}

// Helper: Check if Post A's offered item matches Post B's wanted item
function itemsMatch(haveTitle, wantTitle) {
  const a = normalizeTitle(haveTitle);
  const b = normalizeTitle(wantTitle);
  return a.length > 0 && (a === b || a.includes(b) || b.includes(a));
}

// Automatically discover 2-way (A <-> B) and 3-way (A -> B -> C -> A) swap cycles
async function detectAndProposeCycles() {
  const openPosts = await prisma.swapPost.findMany({
    where: { status: "OPEN" },
    orderBy: { createdAt: "asc" },
  });

  const usedPostIds = new Set();
  const createdCycles = [];

  // 1. Search for 2-way cycles: Post i wants what Post j has, and Post j wants what Post i has
  for (let i = 0; i < openPosts.length; i++) {
    const p1 = openPosts[i];
    if (usedPostIds.has(p1.id)) continue;

    for (let j = i + 1; j < openPosts.length; j++) {
      const p2 = openPosts[j];
      if (usedPostIds.has(p2.id) || p1.userId === p2.userId) continue;

      if (itemsMatch(p1.haveTitle, p2.wantTitle) && itemsMatch(p2.haveTitle, p1.wantTitle)) {
        usedPostIds.add(p1.id);
        usedPostIds.add(p2.id);

        
        const p1TopUp = roundMoney(p2.haveValue - p1.haveValue);
        const p2TopUp = roundMoney(p1.haveValue - p2.haveValue);

        const cycle = await prisma.swapCycle.create({
          data: {
            cycleSize: 2,
            status: "PROPOSED",
            participants: {
              create: [
                {
                  postId: p1.id,
                  userId: p1.userId,
                  givesItem: p1.haveTitle,
                  givesValue: p1.haveValue,
                  receivesItem: p2.haveTitle,
                  receivesValue: p2.haveValue,
                  suggestedTopUp: p1TopUp,
                },
                {
                  postId: p2.id,
                  userId: p2.userId,
                  givesItem: p2.haveTitle,
                  givesValue: p2.haveValue,
                  receivesItem: p1.haveTitle,
                  receivesValue: p1.haveValue,
                  suggestedTopUp: p2TopUp,
                },
              ],
            },
          },
        });

        await prisma.swapPost.updateMany({
          where: { id: { in: [p1.id, p2.id] } },
          data: { status: "MATCHED" },
        });

        createdCycles.push(cycle);
        break;
      }
    }
  }

  // 2. Search for 3-way cycles: p1 wants p2's item, p2 wants p3's item, p3 wants p1's item
  for (let i = 0; i < openPosts.length; i++) {
    const p1 = openPosts[i];
    if (usedPostIds.has(p1.id)) continue;

    for (let j = 0; j < openPosts.length; j++) {
      const p2 = openPosts[j];
      if (i === j || usedPostIds.has(p2.id) || p1.userId === p2.userId) continue;
      if (!itemsMatch(p2.haveTitle, p1.wantTitle)) continue;

      for (let k = 0; k < openPosts.length; k++) {
        const p3 = openPosts[k];
        if (k === i || k === j || usedPostIds.has(p3.id)) continue;
        if (p3.userId === p1.userId || p3.userId === p2.userId) continue;

        if (itemsMatch(p3.haveTitle, p2.wantTitle) && itemsMatch(p1.haveTitle, p3.wantTitle)) {
          usedPostIds.add(p1.id);
          usedPostIds.add(p2.id);
          usedPostIds.add(p3.id);

          const cycle = await prisma.swapCycle.create({
            data: {
              cycleSize: 3,
              status: "PROPOSED",
              participants: {
                create: [
                  {
                    postId: p1.id,
                    userId: p1.userId,
                    givesItem: p1.haveTitle,
                    givesValue: p1.haveValue,
                    receivesItem: p2.haveTitle,
                    receivesValue: p2.haveValue,
                    suggestedTopUp: roundMoney(p2.haveValue - p1.haveValue),
                  },
                  {
                    postId: p2.id,
                    userId: p2.userId,
                    givesItem: p2.haveTitle,
                    givesValue: p2.haveValue,
                    receivesItem: p3.haveTitle,
                    receivesValue: p3.haveValue,
                    suggestedTopUp: roundMoney(p3.haveValue - p2.haveValue),
                  },
                  {
                    postId: p3.id,
                    userId: p3.userId,
                    givesItem: p3.haveTitle,
                    givesValue: p3.haveValue,
                    receivesItem: p1.haveTitle,
                    receivesValue: p1.haveValue,
                    suggestedTopUp: roundMoney(p1.haveValue - p3.haveValue),
                  },
                ],
              },
            },
          });

          await prisma.swapPost.updateMany({
            where: { id: { in: [p1.id, p2.id, p3.id] } },
            data: { status: "MATCHED" },
          });

          createdCycles.push(cycle);
          break;
        }
      }
      if (usedPostIds.has(p1.id)) break;
    }
  }

  return createdCycles;
}

// 1. List all swap posts and proposed/completed 2-way & 3-way swap cycles
router.get("/", async (_req, res) => {
  try {
    const [posts, cycles] = await Promise.all([
      prisma.swapPost.findMany({
        orderBy: { createdAt: "desc" },
        include: { user: { select: { id: true, name: true } } },
      }),
      prisma.swapCycle.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          participants: {
            orderBy: { id: "asc" },
            include: { user: { select: { id: true, name: true, email: true } } },
          },
        },
      }),
    ]);

    res.json({ posts, cycles });
  } catch (err) {
    console.error("GET /api/faria/swaps error:", err);
    res.status(500).json({ error: "Could not load swap data." });
  }
});

// 2. Post a new swap request ("I have X, I want Y") and auto-run chain matcher
router.post("/", requireAuth, async (req, res) => {
  try {
    const haveTitle = String(req.body.haveTitle || "").trim();
    const wantTitle = String(req.body.wantTitle || "").trim();
    const haveValue = Number(req.body.haveValue);
    const wantValue =
      req.body.wantValue !== undefined && req.body.wantValue !== ""
        ? Number(req.body.wantValue)
        : haveValue;

    if (haveTitle.length < 2 || wantTitle.length < 2) {
      return res.status(400).json({ error: "Both offered item and wanted item are required." });
    }
    if (!Number.isFinite(haveValue) || haveValue <= 0) {
      return res.status(400).json({ error: "Estimated value must be greater than 0 BDT." });
    }

    const post = await prisma.swapPost.create({
      data: {
        userId: Number(req.session.user.id),
        haveTitle,
        haveValue: roundMoney(haveValue),
        wantTitle,
        wantValue: roundMoney(Number.isFinite(wantValue) && wantValue > 0 ? wantValue : haveValue),
        status: "OPEN",
      },
    });

    let newCycles = [];
    try {
      newCycles = await detectAndProposeCycles();
    } catch (cycleErr) {
      console.error("Cycle detection warning:", cycleErr);
    }

    res.status(201).json({ post, newCyclesFound: newCycles.length });
  } catch (err) {
    console.error("POST /api/faria/swaps error:", err);
    res.status(500).json({ error: err.message || "Could not create swap request." });
  }
});

// 3. Participant confirms receipt -> swap completes ONLY when every participant confirms
router.patch("/cycles/:cycleId/confirm", requireAuth, async (req, res) => {
  try {
    const cycleId = Number(req.params.cycleId);
    const userId = Number(req.session.user.id);

    const cycle = await prisma.swapCycle.findUnique({
      where: { id: cycleId },
      include: {
        participants: {
          include: { user: { select: { id: true, name: true, email: true } } },
        },
      },
    });

    if (!cycle) return res.status(404).json({ error: "Swap cycle not found." });

    const myLeg = cycle.participants.find((p) => p.userId === userId);
    if (!myLeg) {
      return res.status(403).json({ error: "You are not a participant in this swap cycle." });
    }

    if (!myLeg.confirmedReceipt) {
      await prisma.swapParticipant.update({
        where: { id: myLeg.id },
        data: { confirmedReceipt: true, confirmedAt: new Date() },
      });
    }

    const updatedParticipants = await prisma.swapParticipant.findMany({
      where: { cycleId },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { id: "asc" },
    });

    const allConfirmed = updatedParticipants.every((p) => p.confirmedReceipt);

    if (allConfirmed && cycle.status !== "COMPLETED") {
      const completedAt = new Date();

      await prisma.swapCycle.update({
        where: { id: cycleId },
        data: { status: "COMPLETED" },
      });

      const postIds = updatedParticipants.map((p) => p.postId);
      await prisma.swapPost.updateMany({
        where: { id: { in: postIds } },
        data: { status: "COMPLETED" },
      });

      const chainSummary = updatedParticipants
        .map(
          (p) =>
            `${p.user.name}: gave "${p.givesItem}" (${p.givesValue} BDT) → received "${p.receivesItem}" (${p.receivesValue} BDT) | Top-up: ${
              p.suggestedTopUp > 0
                ? `Paid ${p.suggestedTopUp} BDT`
                : p.suggestedTopUp < 0
                ? `Received ${Math.abs(p.suggestedTopUp)} BDT`
                : "0 BDT"
            }`
        )
        .join("\n");

      await prisma.notificationLog.createMany({
        data: updatedParticipants.map((p) => ({
          userId: p.user.id,
          emailTo: p.user.email,
          subject: `CampusBazaar Swap Receipt — ${cycle.cycleSize}-Way Cycle #${cycle.id}`,
          body: `Receipt #SWAP-${cycle.id}-${p.id}\nCompleted At: ${completedAt.toISOString()}\nParticipant: ${p.user.name} (${p.user.email})\nGave: ${p.givesItem} (${p.givesValue} BDT)\nReceived: ${p.receivesItem} (${p.receivesValue} BDT)\nTop-Up Settlement: ${
            p.suggestedTopUp > 0
              ? `Pay ${p.suggestedTopUp} BDT`
              : p.suggestedTopUp < 0
              ? `Receive ${Math.abs(p.suggestedTopUp)} BDT`
              : "0 BDT (Even Swap)"
          }\n\nFull Chain:\n${chainSummary}`,
        })),
      });
    }

    res.json({ cycleCompleted: allConfirmed });
  } catch (err) {
    console.error("PATCH /api/faria/swaps/cycles/:cycleId/confirm error:", err);
    res.status(500).json({ error: "Could not confirm swap receipt." });
  }

});


module.exports = router;
