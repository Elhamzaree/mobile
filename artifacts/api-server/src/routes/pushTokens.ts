import { Router } from "express";
import { requireAuth, type AuthRequest } from "../lib/auth";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const router = Router();

// In-memory store for push tokens (per user session).
// For production scale, persist to DB. Using a simple Map here to avoid
// needing a schema migration — tokens are re-registered on each login.
const pushTokens = new Map<number, string[]>();

// POST /api/push-tokens — register an Expo push token for the current user
router.post("/api/push-tokens", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const { token } = req.body;
  if (!token || typeof token !== "string") {
    res.status(400).json({ error: "token is required" });
    return;
  }

  const userId = req.userId!;
  const existing = pushTokens.get(userId) ?? [];
  if (!existing.includes(token)) {
    pushTokens.set(userId, [...existing, token]);
  }

  res.json({ success: true });
});

// DELETE /api/push-tokens — unregister push token on logout
router.delete("/api/push-tokens", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const { token } = req.body;
  const userId = req.userId!;
  if (token) {
    const existing = pushTokens.get(userId) ?? [];
    pushTokens.set(userId, existing.filter((t) => t !== token));
  } else {
    pushTokens.delete(userId);
  }
  res.json({ success: true });
});

// Helper exported for use by socket/message handlers to send pushes
export function getUserPushTokens(userId: number): string[] {
  return pushTokens.get(userId) ?? [];
}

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
        tokens.map((to) => ({ to, title: payload.title, body: payload.body, data: payload.data ?? {} }))
      ),
    });
  } catch {
    // Non-critical
  }
}

export default router;
