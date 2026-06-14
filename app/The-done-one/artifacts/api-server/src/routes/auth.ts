import { Router } from "express";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import { db, usersTable, loginHistoryTable, groupsTable, groupMembersTable } from "@workspace/db";
import { eq, or } from "drizzle-orm";
import { signToken, requireAuth, type AuthRequest } from "../lib/auth";
import { RegisterBody, LoginBody, UpdateProfileBody } from "@workspace/api-zod";
import { formatUserProfile } from "../lib/userHelpers";
import { isDisposableEmail } from "../lib/disposableEmails";
import { sendVerificationEmail } from "../lib/email";

const GOOGLE_CLIENT_ID = process.env.VITE_GOOGLE_CLIENT_ID ?? process.env.GOOGLE_CLIENT_ID ?? "";
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID || undefined);

const router = Router();

const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);

function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// POST /auth/register
router.post("/auth/register", async (req, res): Promise<void> => {
  const parsed = RegisterBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { email, password, username, displayName, avatarUrl, statusText } = parsed.data;

  // Block disposable emails
  if (isDisposableEmail(email)) {
    res.status(400).json({ error: "Disposable or temporary email addresses are not allowed. Please use a real email." });
    return;
  }

  // Check uniqueness
  const [existingEmail] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (existingEmail) {
    res.status(409).json({ error: "Email already in use" });
    return;
  }

  const [existingUsername] = await db.select().from(usersTable).where(eq(usersTable.username, username)).limit(1);
  if (existingUsername) {
    res.status(409).json({ error: "Username already taken" });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const isAdmin = ADMIN_EMAILS.has(email.toLowerCase());
  const smtpEnabled = !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

  let otp: string | null = null;
  let otpExpires: Date | null = null;
  let emailVerified = !smtpEnabled; // auto-verify when SMTP not configured

  if (smtpEnabled) {
    otp = generateOTP();
    otpExpires = new Date(Date.now() + 10 * 60 * 1000);
  }

  const [user] = await db
    .insert(usersTable)
    .values({
      email,
      username,
      displayName,
      passwordHash,
      avatarUrl,
      statusText,
      role: isAdmin ? "admin" : "user",
      emailVerified,
      emailVerificationToken: otp,
      emailVerificationExpires: otpExpires,
    })
    .returning();

  if (smtpEnabled && otp) {
    await sendVerificationEmail(email, otp, displayName).catch((err) => {
      console.error("Failed to send verification email:", err.message);
    });
  }

  // Auto-join ALL announcement groups
  const announcementGroups = await db
    .select({ id: groupsTable.id })
    .from(groupsTable)
    .where(eq(groupsTable.isAnnouncement, true));
  if (announcementGroups.length > 0) {
    await db
      .insert(groupMembersTable)
      .values(announcementGroups.map((g) => ({ groupId: g.id, userId: user.id, role: "member" })))
      .onConflictDoNothing();
  }

  const token = signToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified,
  });

  res.status(201).json({ token, user: formatUserProfile(user) });
});

// POST /auth/login
const loginAttemptMap = new Map<string, { count: number; resetAt: number }>();

router.post("/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { email, password } = parsed.data;
  const ip = req.ip ?? "unknown";
  const userAgent = req.headers["user-agent"] ?? "unknown";
  const key = `${ip}:${email}`;
  const now = Date.now();

  // Rate limiting: 10 attempts per 15 min
  const attempt = loginAttemptMap.get(key) ?? { count: 0, resetAt: now + 15 * 60 * 1000 };
  if (now > attempt.resetAt) {
    attempt.count = 0;
    attempt.resetAt = now + 15 * 60 * 1000;
  }
  if (attempt.count >= 10) {
    loginAttemptMap.set(key, attempt);
    res.status(429).json({ error: "Too many login attempts. Please try again in 15 minutes." });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);

  if (!user) {
    attempt.count++;
    loginAttemptMap.set(key, attempt);
    await db.insert(loginHistoryTable).values({ email, ipAddress: ip, userAgent, success: false, failReason: "user_not_found" });
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  if (user.isBanned) {
    await db.insert(loginHistoryTable).values({ userId: user.id, email, ipAddress: ip, userAgent, success: false, failReason: "banned" });
    res.status(403).json({ error: "Your account has been suspended. Contact support for assistance." });
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    attempt.count++;
    loginAttemptMap.set(key, attempt);
    await db.insert(loginHistoryTable).values({ userId: user.id, email, ipAddress: ip, userAgent, success: false, failReason: "wrong_password" });
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  // Reset on success
  loginAttemptMap.delete(key);

  // Auto-promote admin emails
  let role = user.role;
  if (ADMIN_EMAILS.has(email.toLowerCase()) && role !== "admin") {
    await db.update(usersTable).set({ role: "admin" }).where(eq(usersTable.id, user.id));
    role = "admin";
  }

  // Mark online
  await db.update(usersTable).set({ isOnline: true, lastSeen: new Date() }).where(eq(usersTable.id, user.id));

  // Log successful login
  await db.insert(loginHistoryTable).values({ userId: user.id, email, ipAddress: ip, userAgent, success: true });

  const token = signToken({ userId: user.id, email: user.email, role, emailVerified: user.emailVerified });
  const updated = { ...user, isOnline: true, role };

  res.json({ token, user: formatUserProfile(updated) });
});

// POST /auth/logout
router.post("/auth/logout", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  if (req.userId) {
    await db.update(usersTable).set({ isOnline: false, lastSeen: new Date() }).where(eq(usersTable.id, req.userId));
  }
  res.json({ success: true, message: "Logged out" });
});

// GET /auth/me
router.get("/auth/me", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.userId!)).limit(1);
  if (!user) {
    res.status(401).json({ error: "User not found" });
    return;
  }
  res.json(formatUserProfile(user));
});

// PATCH /auth/me/profile
router.patch("/auth/me/profile", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const parsed = UpdateProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updates: Partial<{ displayName: string; avatarUrl: string | null; statusText: string | null }> = {};
  if (parsed.data.displayName != null) updates.displayName = parsed.data.displayName;
  if (parsed.data.avatarUrl !== undefined) updates.avatarUrl = parsed.data.avatarUrl;
  if (parsed.data.statusText !== undefined) updates.statusText = parsed.data.statusText;

  const [updated] = await db.update(usersTable).set(updates).where(eq(usersTable.id, req.userId!)).returning();

  res.json(formatUserProfile(updated));
});

// POST /auth/verify-email
router.post("/auth/verify-email", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const { code } = req.body;
  if (!code || typeof code !== "string") {
    res.status(400).json({ error: "Verification code is required" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.userId!)).limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  if (user.emailVerified) {
    res.json({ message: "Email already verified" });
    return;
  }

  if (!user.emailVerificationToken || user.emailVerificationToken !== code.trim()) {
    res.status(400).json({ error: "Invalid verification code" });
    return;
  }

  if (user.emailVerificationExpires && user.emailVerificationExpires < new Date()) {
    res.status(400).json({ error: "Verification code has expired. Please request a new one." });
    return;
  }

  const [updated] = await db
    .update(usersTable)
    .set({ emailVerified: true, emailVerificationToken: null, emailVerificationExpires: null })
    .where(eq(usersTable.id, req.userId!))
    .returning();

  const newToken = signToken({
    userId: updated.id,
    email: updated.email,
    role: updated.role,
    emailVerified: true,
  });

  res.json({ token: newToken, user: formatUserProfile(updated) });
});

// POST /auth/resend-verification
router.post("/auth/resend-verification", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.userId!)).limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  if (user.emailVerified) {
    res.status(400).json({ error: "Email is already verified" });
    return;
  }

  const otp = generateOTP();
  const otpExpires = new Date(Date.now() + 10 * 60 * 1000);

  await db
    .update(usersTable)
    .set({ emailVerificationToken: otp, emailVerificationExpires: otpExpires })
    .where(eq(usersTable.id, req.userId!));

  await sendVerificationEmail(user.email, otp, user.displayName).catch((err) => {
    console.error("Failed to send verification email:", err.message);
  });

  res.json({ success: true, message: "Verification email sent" });
});

export default router;
