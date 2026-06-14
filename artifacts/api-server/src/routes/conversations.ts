import { Router } from "express";
import { db, usersTable, messagesTable, friendsTable } from "@workspace/db";
import { eq, and, or, desc, sql, ne } from "drizzle-orm";
import { requireAuth, type AuthRequest } from "../lib/auth";
import { GetConversationParams } from "@workspace/api-zod";
import { formatUserSummary, formatUserProfile, areFriends, isEitherBlocked } from "../lib/userHelpers";

const router = Router();

// GET /conversations
router.get("/conversations", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;

  // Get all friends
  const friendRows = await db
    .select()
    .from(friendsTable)
    .where(or(eq(friendsTable.userId, userId), eq(friendsTable.friendId, userId)));

  const friendIds = new Set(friendRows.map((r) => (r.userId === userId ? r.friendId : r.userId)));

  // Also include admin users who sent DMs (even if not friends)
  const adminUsers = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(and(eq(usersTable.role, "admin"), ne(usersTable.id, userId)));

  for (const admin of adminUsers) {
    if (!friendIds.has(admin.id)) {
      // Check if there's actually a message between this admin and the user
      const [hasMsg] = await db
        .select({ id: messagesTable.id })
        .from(messagesTable)
        .where(
          or(
            and(eq(messagesTable.senderId, admin.id), eq(messagesTable.receiverId, userId)),
            and(eq(messagesTable.senderId, userId), eq(messagesTable.receiverId, admin.id)),
          ),
        )
        .limit(1);
      if (hasMsg) {
        friendIds.add(admin.id);
      }
    }
  }

  const conversations = await Promise.all(
    Array.from(friendIds).map(async (friendUserId) => {
      const [user] = await db.select().from(usersTable).where(eq(usersTable.id, friendUserId)).limit(1);
      if (!user) return null;

      // Get last message
      const [lastMsg] = await db
        .select()
        .from(messagesTable)
        .where(
          and(
            or(
              and(eq(messagesTable.senderId, userId), eq(messagesTable.receiverId, friendUserId)),
              and(eq(messagesTable.senderId, friendUserId), eq(messagesTable.receiverId, userId)),
            ),
          ),
        )
        .orderBy(desc(messagesTable.createdAt))
        .limit(1);

      // Count unread
      const [unreadResult] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(messagesTable)
        .where(
          and(
            eq(messagesTable.senderId, friendUserId),
            eq(messagesTable.receiverId, userId),
            eq(messagesTable.isRead, false),
            eq(messagesTable.deletedForReceiver, false),
          ),
        );

      const status = friendIds.has(friendUserId) ? "friends" : "none";

      return {
        friendId: friendUserId,
        user: formatUserSummary(user, userId, status),
        lastMessage: lastMsg?.content ?? null,
        lastMessageAt: lastMsg?.createdAt.toISOString() ?? null,
        lastMessageSenderId: lastMsg?.senderId ?? null,
        unreadCount: unreadResult?.count ?? 0,
      };
    }),
  );

  // Sort by last message time
  const sorted = conversations
    .filter(Boolean)
    .sort((a, b) => {
      const aTime = a!.lastMessageAt ? new Date(a!.lastMessageAt).getTime() : 0;
      const bTime = b!.lastMessageAt ? new Date(b!.lastMessageAt).getTime() : 0;
      return bTime - aTime;
    });

  res.json(sorted);
});

// GET /conversations/:friendId
router.get("/conversations/:friendId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const raw = Array.isArray(req.params.friendId) ? req.params.friendId[0] : req.params.friendId;
  const params = GetConversationParams.safeParse({ friendId: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: "Invalid friend ID" });
    return;
  }

  const { friendId } = params.data;

  const blocked = await isEitherBlocked(userId, friendId);
  if (blocked) {
    res.status(403).json({ error: "Blocked" });
    return;
  }

  const [otherUser] = await db
    .select({ id: usersTable.id, role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.id, friendId))
    .limit(1);

  if (!otherUser) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  // Skip friend check if other user is admin
  if (otherUser.role !== "admin") {
    const friends = await areFriends(userId, friendId);
    if (!friends) {
      res.status(403).json({ error: "Not friends" });
      return;
    }
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, friendId)).limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  res.json({ friendId, user: formatUserProfile(user) });
});

export default router;
