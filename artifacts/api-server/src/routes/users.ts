import { Router } from "express";
import { db, usersTable, friendsTable, groupMembersTable, groupsTable } from "@workspace/db";
import { eq, ilike, or, and, ne, inArray } from "drizzle-orm";
import { requireAuth, type AuthRequest } from "../lib/auth";
import { SearchUsersQueryParams, GetUserByIdParams } from "@workspace/api-zod";
import { formatUserProfile, formatUserSummary, getFriendStatus } from "../lib/userHelpers";

const router = Router();

// GET /users/search
router.get("/users/search", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const parsed = SearchUsersQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { q, limit } = parsed.data;
  const searchLimit = limit ?? 20;

  const users = await db
    .select()
    .from(usersTable)
    .where(
      and(
        ne(usersTable.id, req.userId!),
        or(
          ilike(usersTable.username, `%${q}%`),
          ilike(usersTable.displayName, `%${q}%`),
        ),
      ),
    )
    .limit(searchLimit);

  const results = await Promise.all(
    users.map(async (user) => {
      const friendStatus = await getFriendStatus(req.userId!, user.id);
      return formatUserSummary(user, req.userId, friendStatus);
    }),
  );

  res.json(results);
});

// GET /users/:userId
router.get("/users/:userId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const raw = Array.isArray(req.params.userId) ? req.params.userId[0] : req.params.userId;
  const params = GetUserByIdParams.safeParse({ userId: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: "Invalid user ID" });
    return;
  }

  const targetId = params.data.userId;
  const viewerId = req.userId!;

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, targetId)).limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  // Mutual friends
  const myFriendRows = await db.select({ friendId: friendsTable.friendId }).from(friendsTable).where(eq(friendsTable.userId, viewerId));
  const myFriendIds = new Set(myFriendRows.map((r) => r.friendId));

  const theirFriendRows = await db.select({ friendId: friendsTable.friendId }).from(friendsTable).where(eq(friendsTable.userId, targetId));
  const theirFriendIds = new Set(theirFriendRows.map((r) => r.friendId));

  const mutualIds = [...myFriendIds].filter((id) => theirFriendIds.has(id) && id !== viewerId && id !== targetId);

  let mutualFriends: { id: number; displayName: string; avatarUrl: string | null; username: string }[] = [];
  if (mutualIds.length > 0) {
    const mutualUsers = await db
      .select({ id: usersTable.id, displayName: usersTable.displayName, avatarUrl: usersTable.avatarUrl, username: usersTable.username })
      .from(usersTable)
      .where(inArray(usersTable.id, mutualIds));
    mutualFriends = mutualUsers;
  }

  // Shared groups
  const myGroupRows = await db.select({ groupId: groupMembersTable.groupId }).from(groupMembersTable).where(eq(groupMembersTable.userId, viewerId));
  const myGroupIds = new Set(myGroupRows.map((r) => r.groupId));

  const theirGroupRows = await db.select({ groupId: groupMembersTable.groupId }).from(groupMembersTable).where(eq(groupMembersTable.userId, targetId));
  const sharedGroupIds = theirGroupRows.map((r) => r.groupId).filter((id) => myGroupIds.has(id));

  let sharedGroups: { id: number; name: string; avatarUrl: string | null; isAnnouncement: boolean }[] = [];
  if (sharedGroupIds.length > 0) {
    const groups = await db
      .select({ id: groupsTable.id, name: groupsTable.name, avatarUrl: groupsTable.avatarUrl, isAnnouncement: groupsTable.isAnnouncement })
      .from(groupsTable)
      .where(inArray(groupsTable.id, sharedGroupIds));
    sharedGroups = groups;
  }

  res.json({
    ...formatUserProfile(user),
    mutualFriends,
    sharedGroups,
  });
});

export default router;
