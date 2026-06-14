import { db, usersTable, friendsTable, blocksTable, friendRequestsTable } from "@workspace/db";
import { eq, or, and } from "drizzle-orm";
import type { User } from "@workspace/db";

export function formatUserSummary(user: User, currentUserId?: number, friendStatus?: string) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl ?? null,
    statusText: user.statusText ?? null,
    isOnline: user.isOnline,
    friendStatus: friendStatus ?? "none",
  };
}

export function formatUserProfile(user: User) {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl ?? null,
    statusText: user.statusText ?? null,
    isOnline: user.isOnline,
    lastSeen: user.lastSeen?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    role: user.role ?? "user",
    emailVerified: user.emailVerified ?? false,
    isBanned: user.isBanned ?? false,
    isMuted: user.isMuted ?? false,
  };
}

export async function areFriends(userId: number, otherId: number): Promise<boolean> {
  const [row] = await db
    .select()
    .from(friendsTable)
    .where(
      or(
        and(eq(friendsTable.userId, userId), eq(friendsTable.friendId, otherId)),
        and(eq(friendsTable.userId, otherId), eq(friendsTable.friendId, userId)),
      ),
    )
    .limit(1);
  return !!row;
}

export async function isBlocked(blockerId: number, blockedId: number): Promise<boolean> {
  const [row] = await db
    .select()
    .from(blocksTable)
    .where(and(eq(blocksTable.blockerId, blockerId), eq(blocksTable.blockedId, blockedId)))
    .limit(1);
  return !!row;
}

export async function isEitherBlocked(userId: number, otherId: number): Promise<boolean> {
  const [row] = await db
    .select()
    .from(blocksTable)
    .where(
      or(
        and(eq(blocksTable.blockerId, userId), eq(blocksTable.blockedId, otherId)),
        and(eq(blocksTable.blockerId, otherId), eq(blocksTable.blockedId, userId)),
      ),
    )
    .limit(1);
  return !!row;
}

export async function getFriendStatus(
  currentUserId: number,
  targetUserId: number,
): Promise<string> {
  const blocked = await isEitherBlocked(currentUserId, targetUserId);
  if (blocked) return "blocked";

  const friends = await areFriends(currentUserId, targetUserId);
  if (friends) return "friends";

  const [req] = await db
    .select()
    .from(friendRequestsTable)
    .where(
      and(
        eq(friendRequestsTable.status, "pending"),
        or(
          and(
            eq(friendRequestsTable.fromUserId, currentUserId),
            eq(friendRequestsTable.toUserId, targetUserId),
          ),
          and(
            eq(friendRequestsTable.fromUserId, targetUserId),
            eq(friendRequestsTable.toUserId, currentUserId),
          ),
        ),
      ),
    )
    .limit(1);

  if (req) {
    if (req.fromUserId === currentUserId) return "pending_sent";
    return "pending_received";
  }

  return "none";
}
