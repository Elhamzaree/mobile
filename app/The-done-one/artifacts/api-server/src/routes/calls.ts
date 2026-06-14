import { Router } from "express";
import { db, callsTable } from "@workspace/db";
import { eq, or, and, desc } from "drizzle-orm";
import { requireAuth, type AuthRequest } from "../lib/auth";

const router = Router();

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
