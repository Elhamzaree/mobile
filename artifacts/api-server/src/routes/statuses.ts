import { Router } from "express";
import {
  db, usersTable, friendsTable, blocksTable,
  statusesTable, statusViewsTable, statusReactionsTable, statusMutesTable,
} from "@workspace/db";
import { eq, and, or, gt, lt, inArray, notInArray, desc, sql } from "drizzle-orm";
import { requireAuth, type AuthRequest } from "../lib/auth";
import { pushIfOffline } from "./pushTokens";

const router = Router();
router.use(requireAuth);

const STATUS_EXPIRY_HOURS = 24;
const MAX_STATUSES_PER_DAY = 30;

async function getFriendIds(userId: number): Promise<number[]> {
  const rows = await db
    .select({ id: friendsTable.friendId })
    .from(friendsTable)
    .where(eq(friendsTable.userId, userId));
  const rows2 = await db
    .select({ id: friendsTable.userId })
    .from(friendsTable)
    .where(eq(friendsTable.friendId, userId));
  return [...new Set([...rows.map((r) => r.id), ...rows2.map((r) => r.id)])];
}

async function getMutedUserIds(userId: number): Promise<number[]> {
  const rows = await db
    .select({ mutedUserId: statusMutesTable.mutedUserId })
    .from(statusMutesTable)
    .where(eq(statusMutesTable.muterId, userId));
  return rows.map((r) => r.mutedUserId);
}

async function getViewedStatusIds(userId: number, statusIds: number[]): Promise<Set<number>> {
  if (statusIds.length === 0) return new Set();
  const rows = await db
    .select({ statusId: statusViewsTable.statusId })
    .from(statusViewsTable)
    .where(and(eq(statusViewsTable.viewerId, userId), inArray(statusViewsTable.statusId, statusIds)));
  return new Set(rows.map((r) => r.statusId));
}

function formatStatus(s: typeof statusesTable.$inferSelect, viewed: boolean) {
  return {
    id: s.id,
    userId: s.userId,
    type: s.type,
    mediaUrl: s.mediaUrl,
    thumbnailUrl: s.thumbnailUrl,
    textContent: s.textContent,
    bgColor: s.bgColor,
    caption: s.caption,
    privacy: s.privacy,
    viewCount: s.viewCount,
    viewed,
    expiresAt: s.expiresAt.toISOString(),
    createdAt: s.createdAt.toISOString(),
  };
}

// GET /statuses — friends' active statuses grouped by user
router.get("/statuses", async (req: AuthRequest, res): Promise<void> => {
  const now = new Date();
  const friendIds = await getFriendIds(req.userId!);
  if (friendIds.length === 0) { res.json([]); return; }

  const mutedIds = await getMutedUserIds(req.userId!);
  const visibleIds = friendIds.filter((id) => !mutedIds.includes(id));
  if (visibleIds.length === 0) { res.json([]); return; }

  const statuses = await db
    .select()
    .from(statusesTable)
    .where(and(inArray(statusesTable.userId, visibleIds), gt(statusesTable.expiresAt, now)))
    .orderBy(statusesTable.userId, desc(statusesTable.createdAt));

  if (statuses.length === 0) { res.json([]); return; }

  const statusIds = statuses.map((s) => s.id);
  const viewedSet = await getViewedStatusIds(req.userId!, statusIds);

  const userIds = [...new Set(statuses.map((s) => s.userId))];
  const users = await db
    .select({ id: usersTable.id, displayName: usersTable.displayName, username: usersTable.username, avatarUrl: usersTable.avatarUrl })
    .from(usersTable)
    .where(inArray(usersTable.id, userIds));
  const userMap = Object.fromEntries(users.map((u) => [u.id, u]));

  const grouped: Record<number, { user: typeof users[0]; items: ReturnType<typeof formatStatus>[]; hasUnviewed: boolean }> = {};
  for (const s of statuses) {
    if (!grouped[s.userId]) {
      grouped[s.userId] = { user: userMap[s.userId], items: [], hasUnviewed: false };
    }
    const viewed = viewedSet.has(s.id);
    grouped[s.userId].items.push(formatStatus(s, viewed));
    if (!viewed) grouped[s.userId].hasUnviewed = true;
  }

  const result = Object.values(grouped).sort((a, b) => {
    if (a.hasUnviewed && !b.hasUnviewed) return -1;
    if (!a.hasUnviewed && b.hasUnviewed) return 1;
    return 0;
  });

  res.json(result);
});

// GET /statuses/mine — my own active statuses
router.get("/statuses/mine", async (req: AuthRequest, res): Promise<void> => {
  const now = new Date();
  const statuses = await db
    .select()
    .from(statusesTable)
    .where(and(eq(statusesTable.userId, req.userId!), gt(statusesTable.expiresAt, now)))
    .orderBy(desc(statusesTable.createdAt));
  res.json(statuses.map((s) => formatStatus(s, true)));
});

// POST /statuses — create a status
router.post("/statuses", async (req: AuthRequest, res): Promise<void> => {
  const { type, mediaUrl, thumbnailUrl, textContent, bgColor, caption, privacy } = req.body;

  if (!["text", "image", "video"].includes(type)) {
    res.status(400).json({ error: "type must be text, image, or video" });
    return;
  }
  if (type === "text" && !textContent) {
    res.status(400).json({ error: "textContent is required for text status" });
    return;
  }
  if ((type === "image" || type === "video") && !mediaUrl) {
    res.status(400).json({ error: "mediaUrl is required for image/video status" });
    return;
  }

  // Spam prevention: max 30 statuses per day
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [countRow] = await db
    .select({ count: sql<number>`count(*)` })
    .from(statusesTable)
    .where(and(eq(statusesTable.userId, req.userId!), gt(statusesTable.createdAt, yesterday)));
  if (Number(countRow?.count ?? 0) >= MAX_STATUSES_PER_DAY) {
    res.status(429).json({ error: "Status limit reached. You can post up to 30 statuses per day." });
    return;
  }

  const expiresAt = new Date(Date.now() + STATUS_EXPIRY_HOURS * 60 * 60 * 1000);

  const [status] = await db
    .insert(statusesTable)
    .values({
      userId: req.userId!,
      type,
      mediaUrl: mediaUrl ?? null,
      thumbnailUrl: thumbnailUrl ?? null,
      textContent: textContent ?? null,
      bgColor: bgColor ?? "#6366f1",
      caption: caption ?? null,
      privacy: ["public", "friends"].includes(privacy) ? privacy : "friends",
      expiresAt,
    })
    .returning();

  // Get user info and emit to friends via socket
  const io = req.app.get("io");
  if (io) {
    const friendIds = await getFriendIds(req.userId!);
    for (const fid of friendIds) {
      io.to(`user:${fid}`).emit("status:new", { userId: req.userId! });
    }
  }

  res.status(201).json(formatStatus(status, true));
});

// DELETE /statuses/:id — delete own status
router.delete("/statuses/:id", async (req: AuthRequest, res): Promise<void> => {
  const statusId = Number(req.params.id);
  const [status] = await db.select({ userId: statusesTable.userId }).from(statusesTable).where(eq(statusesTable.id, statusId)).limit(1);
  if (!status) { res.status(404).json({ error: "Status not found" }); return; }
  if (status.userId !== req.userId) { res.status(403).json({ error: "Not your status" }); return; }

  await db.delete(statusesTable).where(eq(statusesTable.id, statusId));
  res.json({ success: true });
});

// POST /statuses/:id/view — mark as viewed
router.post("/statuses/:id/view", async (req: AuthRequest, res): Promise<void> => {
  const statusId = Number(req.params.id);
  const [status] = await db.select().from(statusesTable).where(eq(statusesTable.id, statusId)).limit(1);
  if (!status) { res.status(404).json({ error: "Status not found" }); return; }
  if (status.userId === req.userId) { res.json({ viewCount: status.viewCount }); return; }

  // Upsert view
  const [existing] = await db
    .select({ id: statusViewsTable.id })
    .from(statusViewsTable)
    .where(and(eq(statusViewsTable.statusId, statusId), eq(statusViewsTable.viewerId, req.userId!)))
    .limit(1);

  if (!existing) {
    await db.insert(statusViewsTable).values({ statusId, viewerId: req.userId! });
    const [updated] = await db
      .update(statusesTable)
      .set({ viewCount: sql`${statusesTable.viewCount} + 1` })
      .where(eq(statusesTable.id, statusId))
      .returning({ viewCount: statusesTable.viewCount });

    const newCount = updated?.viewCount ?? status.viewCount + 1;

    // Notify status owner via socket
    const io = req.app.get("io");
    if (io) {
      io.to(`user:${status.userId}`).emit("status:viewed", { statusId, viewerId: req.userId!, viewCount: newCount });
    }

    // Push notification to status owner if offline
    const [viewer] = await db
      .select({ displayName: usersTable.displayName })
      .from(usersTable)
      .where(eq(usersTable.id, req.userId!))
      .limit(1);
    pushIfOffline(status.userId, {
      title: "Status Viewed",
      body: `${viewer?.displayName ?? "Someone"} viewed your status`,
      data: { type: "status_viewed", statusId },
    });

    res.json({ viewCount: newCount });
  } else {
    res.json({ viewCount: status.viewCount });
  }
});

// GET /statuses/:id/views — who viewed (own status only)
router.get("/statuses/:id/views", async (req: AuthRequest, res): Promise<void> => {
  const statusId = Number(req.params.id);
  const [status] = await db.select({ userId: statusesTable.userId }).from(statusesTable).where(eq(statusesTable.id, statusId)).limit(1);
  if (!status) { res.status(404).json({ error: "Status not found" }); return; }
  if (status.userId !== req.userId) { res.status(403).json({ error: "Not your status" }); return; }

  const views = await db
    .select({ viewerId: statusViewsTable.viewerId, viewedAt: statusViewsTable.viewedAt })
    .from(statusViewsTable)
    .where(eq(statusViewsTable.statusId, statusId))
    .orderBy(desc(statusViewsTable.viewedAt));

  const viewerIds = views.map((v) => v.viewerId);
  if (viewerIds.length === 0) { res.json([]); return; }

  const viewers = await db
    .select({ id: usersTable.id, displayName: usersTable.displayName, avatarUrl: usersTable.avatarUrl, username: usersTable.username })
    .from(usersTable)
    .where(inArray(usersTable.id, viewerIds));
  const viewerMap = Object.fromEntries(viewers.map((u) => [u.id, u]));

  res.json(views.map((v) => ({ ...viewerMap[v.viewerId], viewedAt: v.viewedAt.toISOString() })));
});

// POST /statuses/:id/react — add/update emoji reaction
router.post("/statuses/:id/react", async (req: AuthRequest, res): Promise<void> => {
  const statusId = Number(req.params.id);
  const { emoji } = req.body;
  if (!emoji) { res.status(400).json({ error: "emoji is required" }); return; }

  const [existing] = await db
    .select({ id: statusReactionsTable.id })
    .from(statusReactionsTable)
    .where(and(eq(statusReactionsTable.statusId, statusId), eq(statusReactionsTable.userId, req.userId!)))
    .limit(1);

  if (existing) {
    await db.update(statusReactionsTable).set({ emoji }).where(eq(statusReactionsTable.id, existing.id));
  } else {
    await db.insert(statusReactionsTable).values({ statusId, userId: req.userId!, emoji });
  }

  // Notify status owner via socket + push
  const io = req.app.get("io");
  const [statusRow] = await db.select({ userId: statusesTable.userId }).from(statusesTable).where(eq(statusesTable.id, statusId)).limit(1);
  if (statusRow && statusRow.userId !== req.userId) {
    if (io) {
      io.to(`user:${statusRow.userId}`).emit("status:reaction", { statusId, userId: req.userId!, emoji });
    }
    const [reactor] = await db.select({ displayName: usersTable.displayName }).from(usersTable).where(eq(usersTable.id, req.userId!)).limit(1);
    pushIfOffline(statusRow.userId, {
      title: "Status Reaction",
      body: `${reactor?.displayName ?? "Someone"} reacted ${emoji} to your status`,
      data: { type: "status_reaction", statusId },
    });
  }

  res.json({ success: true });
});

// DELETE /statuses/:id/react — remove reaction
router.delete("/statuses/:id/react", async (req: AuthRequest, res): Promise<void> => {
  const statusId = Number(req.params.id);
  await db
    .delete(statusReactionsTable)
    .where(and(eq(statusReactionsTable.statusId, statusId), eq(statusReactionsTable.userId, req.userId!)));
  res.json({ success: true });
});

// GET /status-mutes — list muted users
router.get("/status-mutes", async (req: AuthRequest, res): Promise<void> => {
  const mutes = await db.select().from(statusMutesTable).where(eq(statusMutesTable.muterId, req.userId!));
  const userIds = mutes.map((m) => m.mutedUserId);
  if (userIds.length === 0) { res.json([]); return; }
  const users = await db
    .select({ id: usersTable.id, displayName: usersTable.displayName, avatarUrl: usersTable.avatarUrl, username: usersTable.username })
    .from(usersTable)
    .where(inArray(usersTable.id, userIds));
  res.json(users);
});

// POST /status-mutes — mute a user's statuses
router.post("/status-mutes", async (req: AuthRequest, res): Promise<void> => {
  const { userId } = req.body;
  if (!userId) { res.status(400).json({ error: "userId is required" }); return; }
  const [existing] = await db
    .select({ id: statusMutesTable.id })
    .from(statusMutesTable)
    .where(and(eq(statusMutesTable.muterId, req.userId!), eq(statusMutesTable.mutedUserId, Number(userId))))
    .limit(1);
  if (!existing) {
    await db.insert(statusMutesTable).values({ muterId: req.userId!, mutedUserId: Number(userId) });
  }
  res.json({ success: true });
});

// DELETE /status-mutes/:userId — unmute
router.delete("/status-mutes/:userId", async (req: AuthRequest, res): Promise<void> => {
  const mutedUserId = Number(req.params.userId);
  await db
    .delete(statusMutesTable)
    .where(and(eq(statusMutesTable.muterId, req.userId!), eq(statusMutesTable.mutedUserId, mutedUserId)));
  res.json({ success: true });
});

export default router;
