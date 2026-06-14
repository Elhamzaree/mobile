import { Router } from "express";
import { requireAuth, type AuthRequest } from "../lib/auth";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { isUserOnline } from "../lib/connectedUsers";

const router = Router();

// Initialize push_tokens table on startup
async function initPushTokensTable() {
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS push_tokens (
        user_id INTEGER NOT NULL,
        token TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, token)
      )
    `);
  } catch {
    // Non-critical if table already exists
  }
}
initPushTokensTable();

// POST /push-tokens — register an Expo push token for the current user
router.post("/push-tokens", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const { token } = req.body;
  if (!token || typeof token !== "string") {
    res.status(400).json({ error: "token is required" });
    return;
  }

  const userId = req.userId!;
  try {
    await db.execute(sql`
      INSERT INTO push_tokens (user_id, token) VALUES (${userId}, ${token})
      ON CONFLICT (user_id, token) DO NOTHING
    `);
  } catch {
    // ignore
  }

  res.json({ success: true });
});

// DELETE /push-tokens — unregister push token on logout
router.delete("/push-tokens", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const { token } = req.body;
  const userId = req.userId!;
  try {
    if (token) {
      await db.execute(sql`DELETE FROM push_tokens WHERE user_id = ${userId} AND token = ${token}`);
    } else {
      await db.execute(sql`DELETE FROM push_tokens WHERE user_id = ${userId}`);
    }
  } catch {
    // ignore
  }
  res.json({ success: true });
});

// Get tokens for a user (for push delivery)
export async function getUserPushTokens(userId: number): Promise<string[]> {
  try {
    const rows = await db.execute(sql`SELECT token FROM push_tokens WHERE user_id = ${userId}`);
    return (rows as { rows: { token: string }[] }).rows.map((r) => r.token);
  } catch {
    return [];
  }
}

// Send Expo push notifications (fire-and-forget)
export async function sendPushNotification(tokens: string[], payload: {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}) {
  if (tokens.length === 0) return;
  try {
    await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        tokens.map((to) => ({
          to,
          title: payload.title,
          body: payload.body,
          data: payload.data ?? {},
          sound: "default",
          priority: "high",
        }))
      ),
    });
  } catch {
    // Non-critical
  }
}

// Check if user is offline and send push if so
export async function pushIfOffline(
  recipientId: number,
  payload: { title: string; body: string; data?: Record<string, unknown> }
) {
  if (isUserOnline(recipientId)) return; // skip if online — they'll get the socket event
  const tokens = await getUserPushTokens(recipientId);
  await sendPushNotification(tokens, payload);
}

export default router;
