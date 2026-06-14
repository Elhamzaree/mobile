import { Router } from "express";
import { db, usersTable, friendsTable, friendRequestsTable, blocksTable } from "@workspace/db";
import { eq, or, and } from "drizzle-orm";
import { requireAuth, type AuthRequest } from "../lib/auth";
import {
  SendFriendRequestBody,
  AcceptFriendRequestParams,
  RejectFriendRequestParams,
  CancelFriendRequestParams,
  RemoveFriendParams,
  BlockUserBody,
  UnblockUserParams,
} from "@workspace/api-zod";
import { formatUserSummary, areFriends, isEitherBlocked } from "../lib/userHelpers";
import { pushIfOffline } from "./pushTokens";

const router = Router();

function parseIntParam(val: string | string[]): number {
  const raw = Array.isArray(val) ? val[0] : val;
  return parseInt(raw, 10);
}

// GET /friends
router.get("/friends", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;

  const rows = await db
    .select()
    .from(friendsTable)
    .where(or(eq(friendsTable.userId, userId), eq(friendsTable.friendId, userId)));

  const result = await Promise.all(
    rows.map(async (row) => {
      const friendUserId = row.userId === userId ? row.friendId : row.userId;
      const [user] = await db.select().from(usersTable).where(eq(usersTable.id, friendUserId)).limit(1);
      if (!user) return null;
      return {
        id: row.id,
        user: formatUserSummary(user, userId, "friends"),
        friendsSince: row.createdAt.toISOString(),
        unreadCount: 0,
      };
    }),
  );

  res.json(result.filter(Boolean));
});

// GET /friends/requests/incoming
router.get("/friends/requests/incoming", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;

  const rows = await db
    .select()
    .from(friendRequestsTable)
    .where(and(eq(friendRequestsTable.toUserId, userId), eq(friendRequestsTable.status, "pending")));

  const result = await Promise.all(
    rows.map(async (row) => {
      const [fromUser] = await db.select().from(usersTable).where(eq(usersTable.id, row.fromUserId)).limit(1);
      const [toUser] = await db.select().from(usersTable).where(eq(usersTable.id, row.toUserId)).limit(1);
      if (!fromUser || !toUser) return null;
      return {
        id: row.id,
        fromUser: formatUserSummary(fromUser, userId),
        toUser: formatUserSummary(toUser, userId),
        status: row.status,
        createdAt: row.createdAt.toISOString(),
      };
    }),
  );

  res.json(result.filter(Boolean));
});

// GET /friends/requests/outgoing
router.get("/friends/requests/outgoing", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;

  const rows = await db
    .select()
    .from(friendRequestsTable)
    .where(and(eq(friendRequestsTable.fromUserId, userId), eq(friendRequestsTable.status, "pending")));

  const result = await Promise.all(
    rows.map(async (row) => {
      const [fromUser] = await db.select().from(usersTable).where(eq(usersTable.id, row.fromUserId)).limit(1);
      const [toUser] = await db.select().from(usersTable).where(eq(usersTable.id, row.toUserId)).limit(1);
      if (!fromUser || !toUser) return null;
      return {
        id: row.id,
        fromUser: formatUserSummary(fromUser, userId),
        toUser: formatUserSummary(toUser, userId),
        status: row.status,
        createdAt: row.createdAt.toISOString(),
      };
    }),
  );

  res.json(result.filter(Boolean));
});

// POST /friends/requests
router.post("/friends/requests", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const parsed = SendFriendRequestBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { toUserId } = parsed.data;

  if (toUserId === userId) {
    res.status(400).json({ error: "Cannot send friend request to yourself" });
    return;
  }

  // Check if target user exists
  const [targetUser] = await db.select().from(usersTable).where(eq(usersTable.id, toUserId)).limit(1);
  if (!targetUser) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  // Check blocked
  const blocked = await isEitherBlocked(userId, toUserId);
  if (blocked) {
    res.status(400).json({ error: "Cannot send friend request to this user" });
    return;
  }

  // Check already friends
  const friends = await areFriends(userId, toUserId);
  if (friends) {
    res.status(400).json({ error: "Already friends" });
    return;
  }

  // Check existing pending request
  const [existing] = await db
    .select()
    .from(friendRequestsTable)
    .where(
      and(
        eq(friendRequestsTable.status, "pending"),
        or(
          and(eq(friendRequestsTable.fromUserId, userId), eq(friendRequestsTable.toUserId, toUserId)),
          and(eq(friendRequestsTable.fromUserId, toUserId), eq(friendRequestsTable.toUserId, userId)),
        ),
      ),
    )
    .limit(1);

  if (existing) {
    res.status(400).json({ error: "Friend request already exists" });
    return;
  }

  const [request] = await db
    .insert(friendRequestsTable)
    .values({ fromUserId: userId, toUserId, status: "pending" })
    .returning();

  const [fromUser] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);

  // Push notification to the recipient (fire-and-forget)
  pushIfOffline(toUserId, {
    title: "New Friend Request",
    body: `${fromUser?.displayName ?? "Someone"} sent you a friend request`,
    data: { type: "friend_request", fromUserId: userId },
  });

  res.status(201).json({
    id: request.id,
    fromUser: formatUserSummary(fromUser, userId),
    toUser: formatUserSummary(targetUser, userId),
    status: request.status,
    createdAt: request.createdAt.toISOString(),
  });
});

// POST /friends/requests/:requestId/accept
router.post("/friends/requests/:requestId/accept", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const raw = Array.isArray(req.params.requestId) ? req.params.requestId[0] : req.params.requestId;
  const params = AcceptFriendRequestParams.safeParse({ requestId: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: "Invalid request ID" });
    return;
  }

  const [request] = await db
    .select()
    .from(friendRequestsTable)
    .where(
      and(
        eq(friendRequestsTable.id, params.data.requestId),
        eq(friendRequestsTable.toUserId, userId),
        eq(friendRequestsTable.status, "pending"),
      ),
    )
    .limit(1);

  if (!request) {
    res.status(404).json({ error: "Friend request not found" });
    return;
  }

  // Update request status
  await db
    .update(friendRequestsTable)
    .set({ status: "accepted" })
    .where(eq(friendRequestsTable.id, request.id));

  // Create friendship (bidirectional - one row for easy lookup)
  await db.insert(friendsTable).values({ userId: request.fromUserId, friendId: userId });

  // Push notification to the original sender (fire-and-forget)
  const [accepter] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  pushIfOffline(request.fromUserId, {
    title: "Friend Request Accepted",
    body: `${accepter?.displayName ?? "Someone"} accepted your friend request`,
    data: { type: "friend_accepted", friendId: userId },
  });

  res.json({ success: true, message: "Friend request accepted" });
});

// POST /friends/requests/:requestId/reject
router.post("/friends/requests/:requestId/reject", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const raw = Array.isArray(req.params.requestId) ? req.params.requestId[0] : req.params.requestId;
  const params = RejectFriendRequestParams.safeParse({ requestId: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: "Invalid request ID" });
    return;
  }

  const [request] = await db
    .select()
    .from(friendRequestsTable)
    .where(
      and(
        eq(friendRequestsTable.id, params.data.requestId),
        eq(friendRequestsTable.toUserId, userId),
        eq(friendRequestsTable.status, "pending"),
      ),
    )
    .limit(1);

  if (!request) {
    res.status(404).json({ error: "Friend request not found" });
    return;
  }

  await db
    .update(friendRequestsTable)
    .set({ status: "rejected" })
    .where(eq(friendRequestsTable.id, request.id));

  res.json({ success: true, message: "Friend request rejected" });
});

// POST /friends/requests/:requestId/cancel
router.post("/friends/requests/:requestId/cancel", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const raw = Array.isArray(req.params.requestId) ? req.params.requestId[0] : req.params.requestId;
  const params = CancelFriendRequestParams.safeParse({ requestId: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: "Invalid request ID" });
    return;
  }

  const [request] = await db
    .select()
    .from(friendRequestsTable)
    .where(
      and(
        eq(friendRequestsTable.id, params.data.requestId),
        eq(friendRequestsTable.fromUserId, userId),
        eq(friendRequestsTable.status, "pending"),
      ),
    )
    .limit(1);

  if (!request) {
    res.status(404).json({ error: "Friend request not found" });
    return;
  }

  await db.delete(friendRequestsTable).where(eq(friendRequestsTable.id, request.id));

  res.json({ success: true, message: "Friend request cancelled" });
});

// DELETE /friends/:friendId
router.delete("/friends/:friendId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const raw = Array.isArray(req.params.friendId) ? req.params.friendId[0] : req.params.friendId;
  const params = RemoveFriendParams.safeParse({ friendId: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: "Invalid friend ID" });
    return;
  }

  const { friendId } = params.data;

  const [row] = await db
    .select()
    .from(friendsTable)
    .where(
      or(
        and(eq(friendsTable.userId, userId), eq(friendsTable.friendId, friendId)),
        and(eq(friendsTable.userId, friendId), eq(friendsTable.friendId, userId)),
      ),
    )
    .limit(1);

  if (!row) {
    res.status(404).json({ error: "Friend not found" });
    return;
  }

  await db.delete(friendsTable).where(eq(friendsTable.id, row.id));

  res.json({ success: true, message: "Friend removed" });
});

// GET /blocks
router.get("/blocks", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;

  const rows = await db.select().from(blocksTable).where(eq(blocksTable.blockerId, userId));

  const result = await Promise.all(
    rows.map(async (row) => {
      const [user] = await db.select().from(usersTable).where(eq(usersTable.id, row.blockedId)).limit(1);
      if (!user) return null;
      return {
        id: row.id,
        blockedUser: formatUserSummary(user, userId),
        createdAt: row.createdAt.toISOString(),
      };
    }),
  );

  res.json(result.filter(Boolean));
});

// POST /blocks
router.post("/blocks", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const parsed = BlockUserBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { userId: targetId } = parsed.data;

  if (targetId === userId) {
    res.status(400).json({ error: "Cannot block yourself" });
    return;
  }

  // Check if already blocked
  const [existing] = await db
    .select()
    .from(blocksTable)
    .where(and(eq(blocksTable.blockerId, userId), eq(blocksTable.blockedId, targetId)))
    .limit(1);

  if (existing) {
    res.status(400).json({ error: "User already blocked" });
    return;
  }

  // Remove friendship if exists
  await db.delete(friendsTable).where(
    or(
      and(eq(friendsTable.userId, userId), eq(friendsTable.friendId, targetId)),
      and(eq(friendsTable.userId, targetId), eq(friendsTable.friendId, userId)),
    ),
  );

  // Remove any pending requests
  await db.delete(friendRequestsTable).where(
    or(
      and(eq(friendRequestsTable.fromUserId, userId), eq(friendRequestsTable.toUserId, targetId)),
      and(eq(friendRequestsTable.fromUserId, targetId), eq(friendRequestsTable.toUserId, userId)),
    ),
  );

  await db.insert(blocksTable).values({ blockerId: userId, blockedId: targetId });

  res.status(201).json({ success: true, message: "User blocked" });
});

// DELETE /blocks/:blockedId
router.delete("/blocks/:blockedId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const raw = Array.isArray(req.params.blockedId) ? req.params.blockedId[0] : req.params.blockedId;
  const params = UnblockUserParams.safeParse({ blockedId: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }

  const [row] = await db
    .select()
    .from(blocksTable)
    .where(and(eq(blocksTable.blockerId, userId), eq(blocksTable.blockedId, params.data.blockedId)))
    .limit(1);

  if (!row) {
    res.status(404).json({ error: "Block not found" });
    return;
  }

  await db.delete(blocksTable).where(eq(blocksTable.id, row.id));

  res.json({ success: true, message: "User unblocked" });
});

export default router;
