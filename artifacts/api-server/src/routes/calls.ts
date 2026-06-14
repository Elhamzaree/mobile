import { Router } from "express";
import { db, callsTable, usersTable } from "@workspace/db";
import { eq, or, and, desc } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { requireAuth, type AuthRequest } from "../lib/auth";

const router = Router();

// GET /calls — all calls for the current user (call history page)
router.get("/calls", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const caller = alias(usersTable, "caller");
  const receiver = alias(usersTable, "receiver");

  const calls = await db
    .select({
      id: callsTable.id,
      callId: callsTable.callId,
      callerId: callsTable.callerId,
      receiverId: callsTable.receiverId,
      type: callsTable.type,
      status: callsTable.status,
      startedAt: callsTable.startedAt,
      endedAt: callsTable.endedAt,
      duration: callsTable.duration,
      createdAt: callsTable.createdAt,
      callerName: caller.displayName,
      callerAvatar: caller.avatarUrl,
      receiverName: receiver.displayName,
      receiverAvatar: receiver.avatarUrl,
    })
    .from(callsTable)
    .innerJoin(caller, eq(callsTable.callerId, caller.id))
    .innerJoin(receiver, eq(callsTable.receiverId, receiver.id))
    .where(or(eq(callsTable.callerId, userId), eq(callsTable.receiverId, userId)))
    .orderBy(desc(callsTable.createdAt))
    .limit(50);

  res.json(calls);
});

// GET /calls/:friendId — calls with a specific friend (used by ChatPage)
router.get("/calls/:friendId", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const userId = req.userId!;
  const friendId = parseInt(req.params.friendId, 10);
  if (isNaN(friendId)) { res.status(400).json({ error: "Invalid friend ID" }); return; }

  const calls = await db
    .select()
    .from(callsTable)
    .where(
      or(
        and(eq(callsTable.callerId, userId), eq(callsTable.receiverId, friendId)),
        and(eq(callsTable.callerId, friendId), eq(callsTable.receiverId, userId)),
      ),
    )
    .orderBy(desc(callsTable.createdAt))
    .limit(30);

  res.json(calls);
});

export default router;
