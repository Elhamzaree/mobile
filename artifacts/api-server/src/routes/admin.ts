import { Router } from "express";
import { db, usersTable, messagesTable, reportsTable, announcementsTable, loginHistoryTable, adminLogsTable } from "@workspace/db";
import { eq, desc, ilike, or, count, and, gte, sql, ne } from "drizzle-orm";
import { requireAuth, requireAdmin, requireSuperAdmin, type AuthRequest } from "../lib/auth";
import { formatUserProfile } from "../lib/userHelpers";

const router = Router();

// All admin routes require authentication
router.use(requireAuth);

// --- PUBLIC ROUTES (authenticated but not admin) ---

// GET /announcements (any authenticated user)
router.get("/announcements", async (req, res): Promise<void> => {
  const announcements = await db.select().from(announcementsTable).orderBy(desc(announcementsTable.createdAt)).limit(10);
  res.json(announcements);
});

// POST /reports (any authenticated user)
router.post("/reports", async (req: AuthRequest, res): Promise<void> => {
  const { reportedId, reason, details } = req.body;
  if (!reportedId || !reason) {
    res.status(400).json({ error: "reportedId and reason are required" });
    return;
  }
  if (reportedId === req.userId) {
    res.status(400).json({ error: "You cannot report yourself" });
    return;
  }
  const [report] = await db
    .insert(reportsTable)
    .values({ reporterId: req.userId!, reportedId: Number(reportedId), reason, details: details ?? null })
    .returning();
  res.status(201).json(report);
});

// All /admin/* routes require admin role
router.use("/admin", requireAdmin);

// --- STATS ---

// GET /admin/stats
router.get("/admin/stats", async (req: AuthRequest, res): Promise<void> => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [totalUsersRow] = await db.select({ count: count() }).from(usersTable);
  const [onlineUsersRow] = await db.select({ count: count() }).from(usersTable).where(eq(usersTable.isOnline, true));
  const [totalMessagesRow] = await db.select({ count: count() }).from(messagesTable);
  const [messagesTodayRow] = await db.select({ count: count() }).from(messagesTable).where(gte(messagesTable.createdAt, today));
  const [pendingReportsRow] = await db.select({ count: count() }).from(reportsTable).where(and(eq(reportsTable.status, "pending"), ne(reportsTable.reason, "appeal")));
  const [bannedUsersRow] = await db.select({ count: count() }).from(usersTable).where(eq(usersTable.isBanned, true));
  const [unverifiedUsersRow] = await db.select({ count: count() }).from(usersTable).where(eq(usersTable.emailVerified, false));
  const [pendingAppealsRow] = await db.select({ count: count() }).from(reportsTable).where(and(eq(reportsTable.status, "pending"), eq(reportsTable.reason, "appeal")));

  res.json({
    totalUsers: Number(totalUsersRow?.count ?? 0),
    onlineUsers: Number(onlineUsersRow?.count ?? 0),
    totalMessages: Number(totalMessagesRow?.count ?? 0),
    messagesToday: Number(messagesTodayRow?.count ?? 0),
    pendingReports: Number(pendingReportsRow?.count ?? 0),
    bannedUsers: Number(bannedUsersRow?.count ?? 0),
    unverifiedUsers: Number(unverifiedUsersRow?.count ?? 0),
    pendingAppeals: Number(pendingAppealsRow?.count ?? 0),
  });
});

// --- USERS ---

// GET /admin/users?search=&page=1&limit=20
router.get("/admin/users", async (req: AuthRequest, res): Promise<void> => {
  const search = (req.query.search as string) ?? "";
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const offset = (page - 1) * limit;

  const baseWhere = search
    ? or(
        ilike(usersTable.email, `%${search}%`),
        ilike(usersTable.username, `%${search}%`),
        ilike(usersTable.displayName, `%${search}%`),
      )
    : undefined;

  const [totalRow] = await db.select({ count: count() }).from(usersTable).where(baseWhere);
  const users = await db
    .select()
    .from(usersTable)
    .where(baseWhere)
    .orderBy(desc(usersTable.createdAt))
    .limit(limit)
    .offset(offset);

  res.json({
    users: users.map((u) => ({
      ...formatUserProfile(u),
      banExpiresAt: u.banExpiresAt?.toISOString() ?? null,
    })),
    total: Number(totalRow?.count ?? 0),
    page,
    limit,
  });
});

// POST /admin/users/:id/ban — body: { reason?, expiresAt? (ISO string, null = permanent) }
router.post("/admin/users/:id/ban", async (req: AuthRequest, res): Promise<void> => {
  const targetId = Number(req.params.id);
  const { reason, expiresAt } = req.body;

  const [target] = await db.select({ role: usersTable.role }).from(usersTable).where(eq(usersTable.id, targetId)).limit(1);
  if (!target) { res.status(404).json({ error: "User not found" }); return; }
  if (target.role === "admin") { res.status(403).json({ error: "Cannot ban another admin" }); return; }

  const banExpiresAt = expiresAt ? new Date(expiresAt) : null;

  await db.update(usersTable).set({
    isBanned: true,
    banReason: reason ?? null,
    banExpiresAt,
    forceLogoutAt: new Date(),
  }).where(eq(usersTable.id, targetId));

  const details = [reason, banExpiresAt ? `until ${banExpiresAt.toISOString()}` : "permanent"].filter(Boolean).join(" | ");
  await db.insert(adminLogsTable).values({ adminId: req.userId!, action: "ban_user", targetId, targetType: "user", details: details || null });

  res.json({ success: true });
});

// DELETE /admin/users/:id/ban
router.delete("/admin/users/:id/ban", async (req: AuthRequest, res): Promise<void> => {
  const targetId = Number(req.params.id);
  await db.update(usersTable).set({ isBanned: false, banReason: null, banExpiresAt: null }).where(eq(usersTable.id, targetId));
  await db.insert(adminLogsTable).values({ adminId: req.userId!, action: "unban_user", targetId, targetType: "user" });
  res.json({ success: true });
});

// POST /admin/users/:id/mute (body: { hours: number })
router.post("/admin/users/:id/mute", async (req: AuthRequest, res): Promise<void> => {
  const targetId = Number(req.params.id);
  const hours = Math.max(1, Number(req.body.hours) || 24);
  const muteExpiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);

  await db.update(usersTable).set({ isMuted: true, muteExpiresAt }).where(eq(usersTable.id, targetId));
  await db.insert(adminLogsTable).values({ adminId: req.userId!, action: "mute_user", targetId, targetType: "user", details: `${hours} hours` });

  res.json({ success: true, muteExpiresAt });
});

// DELETE /admin/users/:id/mute
router.delete("/admin/users/:id/mute", async (req: AuthRequest, res): Promise<void> => {
  const targetId = Number(req.params.id);
  await db.update(usersTable).set({ isMuted: false, muteExpiresAt: null }).where(eq(usersTable.id, targetId));
  await db.insert(adminLogsTable).values({ adminId: req.userId!, action: "unmute_user", targetId, targetType: "user" });
  res.json({ success: true });
});

// POST /admin/users/:id/force-logout
router.post("/admin/users/:id/force-logout", async (req: AuthRequest, res): Promise<void> => {
  const targetId = Number(req.params.id);
  await db.update(usersTable).set({ forceLogoutAt: new Date(), isOnline: false }).where(eq(usersTable.id, targetId));
  await db.insert(adminLogsTable).values({ adminId: req.userId!, action: "force_logout", targetId, targetType: "user" });
  res.json({ success: true });
});

// POST /admin/users/:id/role (super admin only)
router.post("/admin/users/:id/role", requireSuperAdmin, async (req: AuthRequest, res): Promise<void> => {
  const targetId = Number(req.params.id);
  const { role } = req.body;
  if (!["user", "moderator", "admin"].includes(role)) {
    res.status(400).json({ error: "Invalid role. Must be user, moderator, or admin." });
    return;
  }
  await db.update(usersTable).set({ role }).where(eq(usersTable.id, targetId));
  await db.insert(adminLogsTable).values({ adminId: req.userId!, action: "change_role", targetId, targetType: "user", details: role });
  res.json({ success: true });
});

// DELETE /admin/users/:id (super admin only — delete account)
router.delete("/admin/users/:id", requireSuperAdmin, async (req: AuthRequest, res): Promise<void> => {
  const targetId = Number(req.params.id);
  if (targetId === req.userId) { res.status(400).json({ error: "Cannot delete your own account" }); return; }

  const [target] = await db.select({ role: usersTable.role }).from(usersTable).where(eq(usersTable.id, targetId)).limit(1);
  if (!target) { res.status(404).json({ error: "User not found" }); return; }
  if (target.role === "admin") { res.status(403).json({ error: "Cannot delete an admin account" }); return; }

  await db.delete(usersTable).where(eq(usersTable.id, targetId));
  await db.insert(adminLogsTable).values({ adminId: req.userId!, action: "delete_user", targetId, targetType: "user" });
  res.json({ success: true });
});

// --- MESSAGES ---

// GET /admin/messages?search=&page=1&limit=20
router.get("/admin/messages", async (req: AuthRequest, res): Promise<void> => {
  const search = (req.query.search as string) ?? "";
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const offset = (page - 1) * limit;

  const baseWhere = search ? ilike(messagesTable.content, `%${search}%`) : undefined;

  const [totalRow] = await db.select({ count: count() }).from(messagesTable).where(baseWhere);
  const messages = await db
    .select()
    .from(messagesTable)
    .where(baseWhere)
    .orderBy(desc(messagesTable.createdAt))
    .limit(limit)
    .offset(offset);

  res.json({ messages, total: Number(totalRow?.count ?? 0), page, limit });
});

// DELETE /admin/messages/:id
router.delete("/admin/messages/:id", async (req: AuthRequest, res): Promise<void> => {
  const messageId = Number(req.params.id);
  await db.delete(messagesTable).where(eq(messagesTable.id, messageId));
  await db.insert(adminLogsTable).values({ adminId: req.userId!, action: "delete_message", targetId: messageId, targetType: "message" });
  res.json({ success: true });
});

// --- REPORTS ---

// GET /admin/reports?status=pending
router.get("/admin/reports", async (req: AuthRequest, res): Promise<void> => {
  const status = (req.query.status as string) ?? "pending";
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Number(req.query.limit) || 20);
  const offset = (page - 1) * limit;

  const baseWhere = and(
    status === "all" ? undefined : eq(reportsTable.status, status),
    ne(reportsTable.reason, "appeal"),
  );

  const [totalRow] = await db.select({ count: count() }).from(reportsTable).where(baseWhere);
  const reports = await db.select().from(reportsTable).where(baseWhere).orderBy(desc(reportsTable.createdAt)).limit(limit).offset(offset);

  res.json({ reports, total: Number(totalRow?.count ?? 0), page, limit });
});

// PATCH /admin/reports/:id (body: { status: "resolved" | "dismissed" })
router.patch("/admin/reports/:id", async (req: AuthRequest, res): Promise<void> => {
  const reportId = Number(req.params.id);
  const { status } = req.body;
  if (!["resolved", "dismissed"].includes(status)) {
    res.status(400).json({ error: "status must be resolved or dismissed" });
    return;
  }
  const [updated] = await db
    .update(reportsTable)
    .set({ status, resolvedBy: req.userId! })
    .where(eq(reportsTable.id, reportId))
    .returning();

  await db.insert(adminLogsTable).values({ adminId: req.userId!, action: `report_${status}`, targetId: reportId, targetType: "report" });
  res.json(updated);
});

// --- APPEALS ---

// GET /admin/appeals?status=pending
router.get("/admin/appeals", async (req: AuthRequest, res): Promise<void> => {
  const status = (req.query.status as string) ?? "pending";
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Number(req.query.limit) || 20);
  const offset = (page - 1) * limit;

  const baseWhere = and(
    eq(reportsTable.reason, "appeal"),
    status === "all" ? undefined : eq(reportsTable.status, status),
  );

  const [totalRow] = await db.select({ count: count() }).from(reportsTable).where(baseWhere);
  const appeals = await db.select().from(reportsTable).where(baseWhere).orderBy(desc(reportsTable.createdAt)).limit(limit).offset(offset);

  // Enrich with user info
  const enriched = await Promise.all(
    appeals.map(async (a) => {
      const [user] = await db
        .select({ id: usersTable.id, username: usersTable.username, displayName: usersTable.displayName, email: usersTable.email, isBanned: usersTable.isBanned, banReason: usersTable.banReason, banExpiresAt: usersTable.banExpiresAt })
        .from(usersTable)
        .where(eq(usersTable.id, a.reporterId))
        .limit(1);
      return { ...a, user: user ?? null };
    }),
  );

  res.json({ appeals: enriched, total: Number(totalRow?.count ?? 0), page, limit });
});

// PATCH /admin/appeals/:id — resolve or dismiss an appeal
router.patch("/admin/appeals/:id", async (req: AuthRequest, res): Promise<void> => {
  const appealId = Number(req.params.id);
  const { status, unban } = req.body;

  if (!["resolved", "dismissed"].includes(status)) {
    res.status(400).json({ error: "status must be resolved or dismissed" });
    return;
  }

  const [appeal] = await db.select().from(reportsTable).where(and(eq(reportsTable.id, appealId), eq(reportsTable.reason, "appeal"))).limit(1);
  if (!appeal) { res.status(404).json({ error: "Appeal not found" }); return; }

  await db.update(reportsTable).set({ status, resolvedBy: req.userId! }).where(eq(reportsTable.id, appealId));

  if (unban && status === "resolved") {
    await db.update(usersTable).set({ isBanned: false, banReason: null, banExpiresAt: null }).where(eq(usersTable.id, appeal.reporterId));
    await db.insert(adminLogsTable).values({ adminId: req.userId!, action: "unban_via_appeal", targetId: appeal.reporterId, targetType: "user" });
  }

  await db.insert(adminLogsTable).values({ adminId: req.userId!, action: `appeal_${status}`, targetId: appealId, targetType: "appeal" });
  res.json({ success: true });
});

// --- ANNOUNCEMENTS ---

// GET /admin/announcements
router.get("/admin/announcements", async (req: AuthRequest, res): Promise<void> => {
  const announcements = await db.select().from(announcementsTable).orderBy(desc(announcementsTable.createdAt));
  res.json(announcements);
});

// POST /admin/announcements
router.post("/admin/announcements", async (req: AuthRequest, res): Promise<void> => {
  const { title, content } = req.body;
  if (!title || !content) {
    res.status(400).json({ error: "title and content are required" });
    return;
  }
  const [announcement] = await db
    .insert(announcementsTable)
    .values({ authorId: req.userId!, title, content })
    .returning();
  await db.insert(adminLogsTable).values({ adminId: req.userId!, action: "create_announcement", targetId: announcement.id, targetType: "announcement" });
  res.status(201).json(announcement);
});

// DELETE /admin/announcements/:id
router.delete("/admin/announcements/:id", async (req: AuthRequest, res): Promise<void> => {
  const id = Number(req.params.id);
  await db.delete(announcementsTable).where(eq(announcementsTable.id, id));
  await db.insert(adminLogsTable).values({ adminId: req.userId!, action: "delete_announcement", targetId: id, targetType: "announcement" });
  res.json({ success: true });
});

// --- ADMIN DIRECT MESSAGE (bypasses friend requirement) ---

// POST /admin/dm/:userId — admin sends a DM to any user without being friends
router.post("/admin/dm/:userId", async (req: AuthRequest, res): Promise<void> => {
  const targetId = Number(req.params.userId);
  const { content } = req.body;
  if (!content || typeof content !== "string" || !content.trim()) {
    res.status(400).json({ error: "content is required" });
    return;
  }
  const [target] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.id, targetId)).limit(1);
  if (!target) { res.status(404).json({ error: "User not found" }); return; }

  const [message] = await db
    .insert(messagesTable)
    .values({ senderId: req.userId!, receiverId: targetId, content: content.trim(), messageType: "text" })
    .returning();

  await db.insert(adminLogsTable).values({ adminId: req.userId!, action: "admin_dm", targetId, targetType: "user", details: content.trim().slice(0, 100) });

  const io = req.app.get("io");
  if (io) {
    const formatted = {
      id: message.id, senderId: message.senderId, receiverId: message.receiverId,
      content: message.content, messageType: message.messageType,
      fileUrl: null, fileName: null, fileMimeType: null, fileSize: null,
      locationLat: null, locationLng: null, locationName: null,
      replyToMessageId: null, replyToMessage: null,
      isRead: false, isEdited: false,
      deletedForSender: false, deletedForReceiver: false,
      createdAt: message.createdAt.toISOString(), updatedAt: message.updatedAt.toISOString(),
    };
    io.to(`user:${targetId}`).emit("new_message", { message: formatted });
    io.to(`user:${req.userId}`).emit("new_message", { message: formatted });
  }

  res.status(201).json({ success: true, messageId: message.id });
});

// POST /admin/broadcast — admin sends a DM to ALL users
router.post("/admin/broadcast", async (req: AuthRequest, res): Promise<void> => {
  const { content } = req.body;
  if (!content || typeof content !== "string" || !content.trim()) {
    res.status(400).json({ error: "content is required" });
    return;
  }

  const allUsers = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(ne(usersTable.id, req.userId!));

  const io = req.app.get("io");
  let sent = 0;

  for (const target of allUsers) {
    const [message] = await db
      .insert(messagesTable)
      .values({ senderId: req.userId!, receiverId: target.id, content: content.trim(), messageType: "text" })
      .returning();

    if (io) {
      const formatted = {
        id: message.id, senderId: message.senderId, receiverId: message.receiverId,
        content: message.content, messageType: message.messageType,
        fileUrl: null, fileName: null, fileMimeType: null, fileSize: null,
        locationLat: null, locationLng: null, locationName: null,
        replyToMessageId: null, replyToMessage: null,
        isRead: false, isEdited: false,
        deletedForSender: false, deletedForReceiver: false,
        createdAt: message.createdAt.toISOString(), updatedAt: message.updatedAt.toISOString(),
      };
      io.to(`user:${target.id}`).emit("new_message", { message: formatted });
    }
    sent++;
  }

  await db.insert(adminLogsTable).values({ adminId: req.userId!, action: "broadcast", targetId: null, targetType: "all_users", details: content.trim().slice(0, 100) });
  res.json({ success: true, sent });
});

// --- ACTIVITY LOGS ---

// GET /admin/activity?type=login|admin&page=1&limit=50
router.get("/admin/activity", async (req: AuthRequest, res): Promise<void> => {
  const type = (req.query.type as string) ?? "login";
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Number(req.query.limit) || 50);
  const offset = (page - 1) * limit;

  if (type === "admin") {
    const [totalRow] = await db.select({ count: count() }).from(adminLogsTable);
    const logs = await db.select().from(adminLogsTable).orderBy(desc(adminLogsTable.createdAt)).limit(limit).offset(offset);
    res.json({ logs, total: Number(totalRow?.count ?? 0), page, limit });
  } else {
    const [totalRow] = await db.select({ count: count() }).from(loginHistoryTable);
    const logs = await db.select().from(loginHistoryTable).orderBy(desc(loginHistoryTable.createdAt)).limit(limit).offset(offset);
    res.json({ logs, total: Number(totalRow?.count ?? 0), page, limit });
  }
});

export default router;
