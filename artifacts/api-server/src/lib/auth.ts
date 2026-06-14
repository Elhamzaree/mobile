import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const JWT_SECRET = process.env.SESSION_SECRET ?? "chatsphere-dev-secret";
const JWT_EXPIRES_IN = "7d";

export interface JwtPayload {
  userId: number;
  email: string;
  role: string;
  emailVerified: boolean;
  iat?: number;
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, JWT_SECRET) as JwtPayload;
}

export interface AuthRequest extends Request {
  userId?: number;
  userEmail?: string;
  userRole?: string;
  userEmailVerified?: boolean;
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const token = authHeader.slice(7);
  try {
    const payload = verifyToken(token);

    const [user] = await db
      .select({
        isBanned: usersTable.isBanned,
        banReason: usersTable.banReason,
        banExpiresAt: usersTable.banExpiresAt,
        forceLogoutAt: usersTable.forceLogoutAt,
      })
      .from(usersTable)
      .where(eq(usersTable.id, payload.userId))
      .limit(1);

    if (!user) {
      res.status(401).json({ error: "User not found" });
      return;
    }

    // Auto-unban if ban has expired
    if (user.isBanned && user.banExpiresAt && user.banExpiresAt < new Date()) {
      await db.update(usersTable)
        .set({ isBanned: false, banReason: null, banExpiresAt: null })
        .where(eq(usersTable.id, payload.userId));
    } else if (user.isBanned) {
      res.status(403).json({
        error: "banned",
        banReason: user.banReason ?? null,
        banExpiresAt: user.banExpiresAt?.toISOString() ?? null,
      });
      return;
    }

    if (user.forceLogoutAt && payload.iat) {
      const forceLogoutTs = Math.floor(user.forceLogoutAt.getTime() / 1000);
      if (forceLogoutTs > payload.iat) {
        res.status(401).json({ error: "Session invalidated. Please login again." });
        return;
      }
    }

    req.userId = payload.userId;
    req.userEmail = payload.email;
    req.userRole = payload.role ?? "user";
    req.userEmailVerified = payload.emailVerified ?? false;
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (req.userRole !== "admin" && req.userRole !== "moderator") {
    res.status(403).json({ error: "Forbidden: admin access required" });
    return;
  }
  next();
}

export function requireSuperAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (req.userRole !== "admin") {
    res.status(403).json({ error: "Forbidden: super-admin access required" });
    return;
  }
  next();
}
