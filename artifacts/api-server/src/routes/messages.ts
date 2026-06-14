import { Router } from "express";
import { db, usersTable, messagesTable, messageReactionsTable } from "@workspace/db";
import { eq, and, or, lt, desc, inArray } from "drizzle-orm";
import { requireAuth, type AuthRequest } from "../lib/auth";
import { getUserPushTokens, sendPushNotification } from "./pushTokens";
import {
  GetMessagesParams,
  GetMessagesQueryParams,
  MarkMessagesReadParams,
  EditMessageParams,
  EditMessageBody,
  DeleteMessageParams,
  DeleteMessageQueryParams,
} from "@workspace/api-zod";
import { areFriends, isEitherBlocked } from "../lib/userHelpers";
import { z } from "zod";

const router = Router();

function parseIntParam(val: string | string[]): number {
  const raw = Array.isArray(val) ? val[0] : val;
  return parseInt(raw, 10);
}

const SendMessageBodyExtended = z.object({
  content: z.string().default(""),
  messageType: z.enum(["text", "image", "video", "audio", "voice", "document", "location"]).default("text"),
  fileUrl: z.string().nullable().optional(),
  fileName: z.string().nullable().optional(),
  fileMimeType: z.string().nullable().optional(),
  fileSize: z.number().int().nullable().optional(),
  locationLat: z.number().nullable().optional(),
  locationLng: z.number().nullable().optional(),
  locationName: z.string().nullable().optional(),
  replyToMessageId: z.number().int().nullable().optional(),
});

export type ReactionMap = Record<string, { count: number; userIds: number[] }>;

function formatMessage(
  msg: typeof messagesTable.$inferSelect,
  replyMsg?: typeof messagesTable.$inferSelect | null,
  reactions: ReactionMap = {},
) {
  return {
    id: msg.id,
    senderId: msg.senderId,
    receiverId: msg.receiverId,
    content: msg.content,
    messageType: msg.messageType,
    fileUrl: msg.fileUrl ?? null,
    fileName: msg.fileName ?? null,
    fileMimeType: msg.fileMimeType ?? null,
    fileSize: msg.fileSize ?? null,
    locationLat: msg.locationLat ? parseFloat(msg.locationLat) : null,
    locationLng: msg.locationLng ? parseFloat(msg.locationLng) : null,
    locationName: msg.locationName ?? null,
    replyToMessageId: msg.replyToMessageId ?? null,
    replyToMessage: replyMsg ? {
      id: replyMsg.id,
      senderId: replyMsg.senderId,
      content: replyMsg.content,
      messageType: replyMsg.messageType,
      fileName: replyMsg.fileName ?? null,
    } : null,
    isRead: msg.isRead,
    isDelivered: msg.isDelivered,
    isEdited: msg.isEdited,
    deletedForSender: msg.deletedForSender,
    deletedForReceiver: msg.deletedForReceiver,
    reactions,
    createdAt: msg.createdAt.toISOString(),
    updatedAt: msg.updatedAt.toISOString(),
  };
}

async function getReplyMessage(replyToMessageId: number | null | undefined) {
  if (!replyToMessageId) return null;
  const [replyMsg] = await db.select().from(messagesTable).where(eq(messagesTable.id, replyToMessageId)).limit(1);
  return replyMsg ?? null;
}

async function buildReactionMap(messageIds: number[]): Promise<Record<number, ReactionMap>> {
  if (messageIds.length === 0) return {};
  const raw = await db.select().from(messageReactionsTable).where(inArray(messageReactionsTable.messageId, messageIds));
  const result: Record<number, ReactionMap> = {};
  for (const r of raw) {
    if (!result[r.messageId]) result[r.messageId] = {};
    if (!result[r.messageId][r.emoji]) result[r.messageId][r.emoji] = { count: 0, userIds: [] };
    result[r.messageId][r.emoji].count++;
    result[r.messageId][r.emoji].userIds.push(r.userId);
  }
  return result;
}

// GET /messages/:friendId
router.get("/messages/:friendId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const friendIdNum = parseIntParam(req.params.friendId);
  const params = GetMessagesParams.safeParse({ friendId: friendIdNum });
  if (!params.success) {
    res.status(400).json({ error: "Invalid friend ID" });
    return;
  }

  const qp = GetMessagesQueryParams.safeParse(req.query);
  const limit = qp.success ? (qp.data.limit ?? 50) : 50;
  const before = qp.success ? qp.data.before : undefined;

  // Skip friend check if the other user is an admin
  const [otherUserCheck] = await db.select({ role: usersTable.role }).from(usersTable).where(eq(usersTable.id, params.data.friendId)).limit(1);
  const otherIsAdmin = otherUserCheck?.role === "admin";

  if (!otherIsAdmin) {
    const friends = await areFriends(userId, params.data.friendId);
    if (!friends) {
      res.status(403).json({ error: "Not friends" });
      return;
    }
  }

  const blocked = await isEitherBlocked(userId, params.data.friendId);
  if (blocked) {
    res.status(403).json({ error: "Blocked" });
    return;
  }

  const conditions: ReturnType<typeof eq>[] = [
    or(
      and(eq(messagesTable.senderId, userId), eq(messagesTable.receiverId, params.data.friendId)),
      and(eq(messagesTable.senderId, params.data.friendId), eq(messagesTable.receiverId, userId)),
    ) as any,
  ];

  if (before) {
    conditions.push(lt(messagesTable.id, before) as any);
  }

  const messages = await db
    .select()
    .from(messagesTable)
    .where(and(...conditions))
    .orderBy(desc(messagesTable.createdAt))
    .limit(limit);

  const filtered = messages
    .filter((msg) => {
      if (msg.senderId === userId && msg.deletedForSender) return false;
      if (msg.receiverId === userId && msg.deletedForReceiver) return false;
      return true;
    })
    .reverse();

  // Batch-fetch reactions and reply messages
  const messageIds = filtered.map((m) => m.id);
  const reactionMap = await buildReactionMap(messageIds);

  const result = await Promise.all(
    filtered.map(async (msg) => {
      const replyMsg = await getReplyMessage(msg.replyToMessageId);
      return formatMessage(msg, replyMsg, reactionMap[msg.id] ?? {});
    }),
  );

  // Mark as delivered for messages sent by friend
  const undeliveredIds = filtered
    .filter((m) => m.senderId === params.data.friendId && !m.isDelivered)
    .map((m) => m.id);
  if (undeliveredIds.length > 0) {
    await db.update(messagesTable).set({ isDelivered: true }).where(inArray(messagesTable.id, undeliveredIds));
    const io = req.app.get("io");
    if (io) {
      io.to(`user:${params.data.friendId}`).emit("message_delivered", { friendId: userId });
    }
  }

  res.json(result);
});

// POST /messages/:friendId
router.post("/messages/:friendId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const friendIdNum = parseIntParam(req.params.friendId);
  const params = GetMessagesParams.safeParse({ friendId: friendIdNum });
  if (!params.success) {
    res.status(400).json({ error: "Invalid friend ID" });
    return;
  }

  const body = SendMessageBodyExtended.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const { messageType, content, fileUrl, fileName, fileMimeType, fileSize, locationLat, locationLng, locationName, replyToMessageId } = body.data;

  if (messageType === "text" && !content.trim()) {
    res.status(400).json({ error: "Text messages require content" });
    return;
  }
  if (["image", "video", "audio", "voice", "document"].includes(messageType) && !fileUrl) {
    res.status(400).json({ error: `${messageType} messages require fileUrl` });
    return;
  }
  if (messageType === "location" && (locationLat == null || locationLng == null)) {
    res.status(400).json({ error: "Location messages require locationLat and locationLng" });
    return;
  }

  // Skip friend check if messaging an admin
  const [otherUserPost] = await db.select({ role: usersTable.role }).from(usersTable).where(eq(usersTable.id, params.data.friendId)).limit(1);
  const otherIsAdminPost = otherUserPost?.role === "admin";

  if (!otherIsAdminPost) {
    const friends = await areFriends(userId, params.data.friendId);
    if (!friends) {
      res.status(403).json({ error: "You can only message friends" });
      return;
    }
  }

  const blocked = await isEitherBlocked(userId, params.data.friendId);
  if (blocked) {
    res.status(403).json({ error: "Blocked" });
    return;
  }

  if (replyToMessageId) {
    const [replyTarget] = await db.select().from(messagesTable).where(eq(messagesTable.id, replyToMessageId)).limit(1);
    if (!replyTarget) {
      res.status(404).json({ error: "Reply target message not found" });
      return;
    }
  }

  const [message] = await db
    .insert(messagesTable)
    .values({
      senderId: userId,
      receiverId: params.data.friendId,
      content: content || "",
      messageType,
      fileUrl: fileUrl ?? null,
      fileName: fileName ?? null,
      fileMimeType: fileMimeType ?? null,
      fileSize: fileSize ?? null,
      locationLat: locationLat != null ? String(locationLat) : null,
      locationLng: locationLng != null ? String(locationLng) : null,
      locationName: locationName ?? null,
      replyToMessageId: replyToMessageId ?? null,
    })
    .returning();

  const replyMsg = await getReplyMessage(message.replyToMessageId);
  const formatted = formatMessage(message, replyMsg, {});

  const io = req.app.get("io");
  if (io) {
    io.to(`user:${params.data.friendId}`).emit("new_message", { message: formatted });
    io.to(`user:${userId}`).emit("new_message", { message: formatted });
  }

  // Push notification for offline recipients
  const [senderUser] = await db
    .select({ displayName: usersTable.displayName })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);

  const recipientTokens = getUserPushTokens(params.data.friendId);
  if (recipientTokens.length > 0) {
    sendPushNotification(recipientTokens, {
      title: senderUser?.displayName ?? "New message",
      body: formatted.content || "📎 Attachment",
      data: { friendId: userId, screen: "chat" },
    });
  }

  res.status(201).json(formatted);
});

// POST /messages/:friendId/read
router.post("/messages/:friendId/read", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const friendIdNum = parseIntParam(req.params.friendId);
  const params = MarkMessagesReadParams.safeParse({ friendId: friendIdNum });
  if (!params.success) {
    res.status(400).json({ error: "Invalid friend ID" });
    return;
  }

  await db
    .update(messagesTable)
    .set({ isRead: true, isDelivered: true })
    .where(
      and(
        eq(messagesTable.senderId, params.data.friendId),
        eq(messagesTable.receiverId, userId),
        eq(messagesTable.isRead, false),
      ),
    );

  const io = req.app.get("io");
  if (io) {
    io.to(`user:${params.data.friendId}`).emit("message_read", { friendId: userId });
  }

  res.json({ success: true, message: "Messages marked as read" });
});

// PATCH /messages/single/:messageId
router.patch("/messages/single/:messageId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const messageIdNum = parseIntParam(req.params.messageId);
  const params = EditMessageParams.safeParse({ messageId: messageIdNum });
  if (!params.success) {
    res.status(400).json({ error: "Invalid message ID" });
    return;
  }

  const body = EditMessageBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [message] = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.id, params.data.messageId))
    .limit(1);

  if (!message) {
    res.status(404).json({ error: "Message not found" });
    return;
  }

  if (message.senderId !== userId) {
    res.status(403).json({ error: "Cannot edit someone else's message" });
    return;
  }

  if (message.messageType !== "text") {
    res.status(400).json({ error: "Only text messages can be edited" });
    return;
  }

  const [updated] = await db
    .update(messagesTable)
    .set({ content: body.data.content, isEdited: true })
    .where(eq(messagesTable.id, message.id))
    .returning();

  const replyMsg = await getReplyMessage(updated.replyToMessageId);
  const reactionMap = await buildReactionMap([updated.id]);
  const formatted = formatMessage(updated, replyMsg, reactionMap[updated.id] ?? {});

  const io = req.app.get("io");
  if (io) {
    io.to(`user:${message.receiverId}`).emit("message_edited", { message: formatted });
    io.to(`user:${userId}`).emit("message_edited", { message: formatted });
  }

  res.json(formatted);
});

// DELETE /messages/single/:messageId
router.delete("/messages/single/:messageId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const messageIdNum = parseIntParam(req.params.messageId);
  const params = DeleteMessageParams.safeParse({ messageId: messageIdNum });
  if (!params.success) {
    res.status(400).json({ error: "Invalid message ID" });
    return;
  }

  const qp = DeleteMessageQueryParams.safeParse(req.query);
  const forBoth = qp.success ? qp.data.forBoth : false;

  const [message] = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.id, params.data.messageId))
    .limit(1);

  if (!message) {
    res.status(404).json({ error: "Message not found" });
    return;
  }

  if (message.senderId !== userId && message.receiverId !== userId) {
    res.status(403).json({ error: "Cannot delete this message" });
    return;
  }

  if (forBoth && message.senderId !== userId) {
    res.status(403).json({ error: "Only sender can delete for both" });
    return;
  }

  if (forBoth) {
    await db
      .update(messagesTable)
      .set({ deletedForSender: true, deletedForReceiver: true })
      .where(eq(messagesTable.id, message.id));
  } else {
    if (message.senderId === userId) {
      await db.update(messagesTable).set({ deletedForSender: true }).where(eq(messagesTable.id, message.id));
    } else {
      await db.update(messagesTable).set({ deletedForReceiver: true }).where(eq(messagesTable.id, message.id));
    }
  }

  const io = req.app.get("io");
  if (io) {
    io.to(`user:${message.senderId}`).emit("message_deleted", { messageId: message.id, forBoth });
    if (forBoth) {
      io.to(`user:${message.receiverId}`).emit("message_deleted", { messageId: message.id, forBoth });
    }
  }

  res.json({ success: true, message: "Message deleted" });
});

// POST /messages/:messageId/react
router.post("/messages/:messageId/react", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const messageId = parseIntParam(req.params.messageId);
  const { emoji } = req.body;

  if (!emoji || typeof emoji !== "string" || emoji.trim().length === 0) {
    res.status(400).json({ error: "emoji is required" });
    return;
  }

  const [message] = await db.select().from(messagesTable).where(eq(messagesTable.id, messageId)).limit(1);
  if (!message) {
    res.status(404).json({ error: "Message not found" });
    return;
  }

  // Only participants can react
  if (message.senderId !== userId && message.receiverId !== userId) {
    res.status(403).json({ error: "Cannot react to this message" });
    return;
  }

  // Toggle: remove if exists, add if not
  const [existing] = await db
    .select()
    .from(messageReactionsTable)
    .where(
      and(
        eq(messageReactionsTable.messageId, messageId),
        eq(messageReactionsTable.userId, userId),
        eq(messageReactionsTable.emoji, emoji.trim()),
      ),
    )
    .limit(1);

  if (existing) {
    await db.delete(messageReactionsTable).where(eq(messageReactionsTable.id, existing.id));
  } else {
    await db.insert(messageReactionsTable).values({ messageId, userId, emoji: emoji.trim() });
  }

  const reactionMap = await buildReactionMap([messageId]);
  const reactions = reactionMap[messageId] ?? {};

  const io = req.app.get("io");
  if (io) {
    io.to(`user:${message.senderId}`).emit("message_reaction", { messageId, reactions });
    io.to(`user:${message.receiverId}`).emit("message_reaction", { messageId, reactions });
  }

  res.json({ reactions });
});

export default router;
