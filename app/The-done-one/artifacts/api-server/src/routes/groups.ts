import { Router } from "express";
import { db, usersTable, groupsTable, groupMembersTable, groupMessagesTable } from "@workspace/db";
import { eq, and, inArray, desc } from "drizzle-orm";
import { requireAuth, type AuthRequest } from "../lib/auth";
import { z } from "zod";

const router = Router();

function formatGroupMessage(
  msg: typeof groupMessagesTable.$inferSelect,
  sender: { id: number; displayName: string; avatarUrl: string | null; username: string },
  replyMsg?: typeof groupMessagesTable.$inferSelect | null,
) {
  return {
    id: msg.id,
    groupId: msg.groupId,
    senderId: msg.senderId,
    sender: { id: sender.id, displayName: sender.displayName, avatarUrl: sender.avatarUrl, username: sender.username },
    content: msg.content,
    messageType: msg.messageType,
    fileUrl: msg.fileUrl ?? null,
    fileName: msg.fileName ?? null,
    fileMimeType: msg.fileMimeType ?? null,
    fileSize: msg.fileSize ?? null,
    replyToMessageId: msg.replyToMessageId ?? null,
    replyToMessage: replyMsg
      ? { id: replyMsg.id, senderId: replyMsg.senderId, content: replyMsg.content, messageType: replyMsg.messageType, fileName: replyMsg.fileName ?? null }
      : null,
    isEdited: msg.isEdited,
    createdAt: msg.createdAt.toISOString(),
    updatedAt: msg.updatedAt.toISOString(),
  };
}

// GET /groups — list user's groups
router.get("/groups", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const memberships = await db
    .select()
    .from(groupMembersTable)
    .where(eq(groupMembersTable.userId, userId));

  if (memberships.length === 0) {
    res.json([]);
    return;
  }

  const groupIds = memberships.map((m) => m.groupId);
  const groups = await db
    .select()
    .from(groupsTable)
    .where(inArray(groupsTable.id, groupIds));

  // For each group get latest message and member count
  const result = await Promise.all(
    groups.map(async (g) => {
      const [latestMsg] = await db
        .select()
        .from(groupMessagesTable)
        .where(eq(groupMessagesTable.groupId, g.id))
        .orderBy(desc(groupMessagesTable.createdAt))
        .limit(1);

      const members = await db
        .select({ id: groupMembersTable.id, userId: groupMembersTable.userId })
        .from(groupMembersTable)
        .where(eq(groupMembersTable.groupId, g.id));

      return {
        id: g.id,
        name: g.name,
        description: g.description ?? null,
        avatarUrl: g.avatarUrl ?? null,
        isAnnouncement: g.isAnnouncement,
        createdBy: g.createdBy,
        memberCount: members.length,
        lastMessage: latestMsg?.content ?? null,
        lastMessageAt: latestMsg?.createdAt?.toISOString() ?? null,
        createdAt: g.createdAt.toISOString(),
      };
    }),
  );

  // Announcement groups always appear first
  result.sort((a, b) => {
    if (a.isAnnouncement && !b.isAnnouncement) return -1;
    if (!a.isAnnouncement && b.isAnnouncement) return 1;
    return 0;
  });

  res.json(result);
});

// POST /groups — create group
router.post("/groups", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const isAdmin = req.userRole === "admin" || req.userRole === "moderator";

  const schema = z.object({
    name: z.string().min(1).max(100),
    description: z.string().max(500).optional(),
    memberIds: z.array(z.number().int()).max(50).optional(),
    isAnnouncement: z.boolean().optional(),
  });

  const body = schema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const wantsAnnouncement = body.data.isAnnouncement === true;

  // Only admins can create announcement groups
  if (wantsAnnouncement && !isAdmin) {
    res.status(403).json({ error: "Only admins can create announcement groups" });
    return;
  }

  // Regular groups require at least one member
  if (!wantsAnnouncement && (!body.data.memberIds || body.data.memberIds.length === 0)) {
    res.status(400).json({ error: "Please select at least one member" });
    return;
  }

  const [group] = await db
    .insert(groupsTable)
    .values({
      name: body.data.name,
      description: body.data.description,
      createdBy: userId,
      isAnnouncement: wantsAnnouncement,
    })
    .returning();

  let memberEntries: { groupId: number; userId: number; role: string }[];

  if (wantsAnnouncement) {
    // Auto-join every existing user as member, creator as admin
    const allUsers = await db.select({ id: usersTable.id }).from(usersTable);
    memberEntries = allUsers.map((u) => ({
      groupId: group.id,
      userId: u.id,
      role: u.id === userId ? "admin" : "member",
    }));
  } else {
    memberEntries = [
      { groupId: group.id, userId, role: "admin" },
      ...(body.data.memberIds ?? [])
        .filter((id) => id !== userId)
        .map((id) => ({ groupId: group.id, userId: id, role: "member" })),
    ];
  }

  await db.insert(groupMembersTable).values(memberEntries).onConflictDoNothing();

  // Notify members via socket
  const io = req.app.get("io");
  if (io) {
    memberEntries.forEach(({ userId: uid }) => {
      io.to(`user:${uid}`).emit("group_joined", { groupId: group.id, name: group.name, isAnnouncement: group.isAnnouncement });
    });
  }

  res.status(201).json({
    id: group.id,
    name: group.name,
    description: group.description ?? null,
    avatarUrl: group.avatarUrl ?? null,
    isAnnouncement: group.isAnnouncement,
    createdBy: group.createdBy,
    memberCount: memberEntries.length,
    createdAt: group.createdAt.toISOString(),
  });
});

// GET /groups/:groupId — get group details with members
router.get("/groups/:groupId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const groupId = parseInt(req.params.groupId, 10);
  if (isNaN(groupId)) { res.status(400).json({ error: "Invalid group ID" }); return; }

  const isMember = await db
    .select()
    .from(groupMembersTable)
    .where(and(eq(groupMembersTable.groupId, groupId), eq(groupMembersTable.userId, userId)))
    .limit(1);

  if (isMember.length === 0) { res.status(403).json({ error: "Not a member of this group" }); return; }

  const [group] = await db.select().from(groupsTable).where(eq(groupsTable.id, groupId)).limit(1);
  if (!group) { res.status(404).json({ error: "Group not found" }); return; }

  const members = await db
    .select({ id: usersTable.id, displayName: usersTable.displayName, username: usersTable.username, avatarUrl: usersTable.avatarUrl, isOnline: usersTable.isOnline, role: groupMembersTable.role })
    .from(groupMembersTable)
    .innerJoin(usersTable, eq(groupMembersTable.userId, usersTable.id))
    .where(eq(groupMembersTable.groupId, groupId));

  res.json({
    id: group.id,
    name: group.name,
    description: group.description ?? null,
    avatarUrl: group.avatarUrl ?? null,
    isAnnouncement: group.isAnnouncement,
    createdBy: group.createdBy,
    members,
    createdAt: group.createdAt.toISOString(),
  });
});

// GET /groups/:groupId/messages — get group messages
router.get("/groups/:groupId/messages", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const groupId = parseInt(req.params.groupId, 10);
  if (isNaN(groupId)) { res.status(400).json({ error: "Invalid group ID" }); return; }

  const isMember = await db
    .select()
    .from(groupMembersTable)
    .where(and(eq(groupMembersTable.groupId, groupId), eq(groupMembersTable.userId, userId)))
    .limit(1);

  if (isMember.length === 0) { res.status(403).json({ error: "Not a member" }); return; }

  const messages = await db
    .select()
    .from(groupMessagesTable)
    .where(eq(groupMessagesTable.groupId, groupId))
    .orderBy(desc(groupMessagesTable.createdAt))
    .limit(100);

  messages.reverse();

  const senderIds = [...new Set(messages.map((m) => m.senderId))];
  const senders = senderIds.length > 0
    ? await db.select({ id: usersTable.id, displayName: usersTable.displayName, username: usersTable.username, avatarUrl: usersTable.avatarUrl }).from(usersTable).where(inArray(usersTable.id, senderIds))
    : [];

  const senderMap = Object.fromEntries(senders.map((s) => [s.id, s]));

  const result = messages.map((msg) => {
    const sender = senderMap[msg.senderId] ?? { id: msg.senderId, displayName: "Unknown", username: "", avatarUrl: null };
    return formatGroupMessage(msg, sender);
  });

  res.json(result);
});

// POST /groups/:groupId/messages — send group message
router.post("/groups/:groupId/messages", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const groupId = parseInt(req.params.groupId, 10);
  if (isNaN(groupId)) { res.status(400).json({ error: "Invalid group ID" }); return; }

  const isMember = await db
    .select()
    .from(groupMembersTable)
    .where(and(eq(groupMembersTable.groupId, groupId), eq(groupMembersTable.userId, userId)))
    .limit(1);

  if (isMember.length === 0) { res.status(403).json({ error: "Not a member" }); return; }

  // Announcement groups: only admin/moderator can post
  const [group] = await db.select({ isAnnouncement: groupsTable.isAnnouncement }).from(groupsTable).where(eq(groupsTable.id, groupId)).limit(1);
  if (group?.isAnnouncement && req.userRole !== "admin" && req.userRole !== "moderator") {
    res.status(403).json({ error: "Only admins can post in announcement channels" });
    return;
  }

  const schema = z.object({
    content: z.string().default(""),
    messageType: z.enum(["text", "image", "video", "audio", "voice", "document", "sticker"]).default("text"),
    fileUrl: z.string().nullable().optional(),
    fileName: z.string().nullable().optional(),
    fileMimeType: z.string().nullable().optional(),
    fileSize: z.number().int().nullable().optional(),
    replyToMessageId: z.number().int().nullable().optional(),
  });

  const body = schema.safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: body.error.message }); return; }

  const [sender] = await db.select({ id: usersTable.id, displayName: usersTable.displayName, username: usersTable.username, avatarUrl: usersTable.avatarUrl }).from(usersTable).where(eq(usersTable.id, userId)).limit(1);

  const [msg] = await db
    .insert(groupMessagesTable)
    .values({
      groupId,
      senderId: userId,
      content: body.data.content || "",
      messageType: body.data.messageType,
      fileUrl: body.data.fileUrl ?? null,
      fileName: body.data.fileName ?? null,
      fileMimeType: body.data.fileMimeType ?? null,
      fileSize: body.data.fileSize ?? null,
      replyToMessageId: body.data.replyToMessageId ?? null,
    })
    .returning();

  const formatted = formatGroupMessage(msg, sender);

  const io = req.app.get("io");
  if (io) {
    io.to(`group:${groupId}`).emit("new_group_message", { message: formatted });
  }

  res.status(201).json(formatted);
});

export default router;
