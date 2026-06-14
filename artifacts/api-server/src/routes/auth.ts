import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { OAuth2Client } from "google-auth-library";
import { db, usersTable, loginHistoryTable, groupsTable, groupMembersTable, reportsTable } from "@workspace/db";
import { eq, or } from "drizzle-orm";
import { signToken, requireAuth, type AuthRequest } from "../lib/auth";
import { RegisterBody, LoginBody, UpdateProfileBody } from "@workspace/api-zod";
import { formatUserProfile } from "../lib/userHelpers";
import { isDisposableEmail } from "../lib/disposableEmails";
import { sendVerificationEmail, sendPasswordResetEmail, sendChangePasswordEmail, sendAppealNotificationEmail } from "../lib/email";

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

  // Check uniqueness — if the account exists but is unverified, delete it and let them re-register
  const [existingEmail] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (existingEmail) {
    if (!existingEmail.emailVerified) {
      await db.delete(usersTable).where(eq(usersTable.id, existingEmail.id));
    } else {
      res.status(409).json({ error: "Email already in use" });
      return;
    }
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

  const { email: rawEmail, password } = parsed.data;
  const email = rawEmail.trim().toLowerCase();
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
    // Auto-unban if expired
    if (user.banExpiresAt && user.banExpiresAt < new Date()) {
      await db.update(usersTable).set({ isBanned: false, banReason: null, banExpiresAt: null }).where(eq(usersTable.id, user.id));
    } else {
      await db.insert(loginHistoryTable).values({ userId: user.id, email, ipAddress: ip, userAgent, success: false, failReason: "banned" });
      res.status(403).json({
        error: "banned",
        banReason: user.banReason ?? null,
        banExpiresAt: user.banExpiresAt?.toISOString() ?? null,
      });
      return;
    }
  }

  const valid = await bcrypt.compare(password, user.passwordHash ?? "");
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
    const existingToken = signToken({ userId: user.id, email: user.email, role: user.role, emailVerified: true });
    res.json({ token: existingToken, user: formatUserProfile(user) });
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

// PATCH /auth/me/email  — update email while unverified
router.patch("/auth/me/email", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const { email } = req.body;
  if (!email || typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: "Please enter a valid email address" });
    return;
  }

  if (isDisposableEmail(email)) {
    res.status(400).json({ error: "Disposable or temporary email addresses are not allowed." });
    return;
  }

  const normalised = email.trim().toLowerCase();

  // Check not already taken by another account
  const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, normalised)).limit(1);
  if (existing && existing.id !== req.userId) {
    res.status(409).json({ error: "That email is already in use by another account." });
    return;
  }

  const otp = generateOTP();
  const otpExpires = new Date(Date.now() + 10 * 60 * 1000);

  const [user] = await db
    .update(usersTable)
    .set({ email: normalised, emailVerified: false, emailVerificationToken: otp, emailVerificationExpires: otpExpires })
    .where(eq(usersTable.id, req.userId!))
    .returning();

  await sendVerificationEmail(normalised, otp, user.displayName).catch((err) => {
    console.error("Failed to send verification email:", err.message);
  });

  const newToken = signToken({ userId: user.id, email: user.email, role: user.role, emailVerified: false });
  res.json({ token: newToken, user: formatUserProfile(user) });
});

// POST /auth/forgot-password
const forgotPasswordAttemptMap = new Map<string, { count: number; resetAt: number }>();

router.post("/auth/forgot-password", async (req, res): Promise<void> => {
  const { email } = req.body;
  if (!email || typeof email !== "string") {
    res.status(400).json({ error: "Email is required" });
    return;
  }

  // Rate limit: 3 requests per 15 min per IP
  const ip = req.ip ?? "unknown";
  const now = Date.now();
  const attempt = forgotPasswordAttemptMap.get(ip) ?? { count: 0, resetAt: now + 15 * 60 * 1000 };
  if (now > attempt.resetAt) { attempt.count = 0; attempt.resetAt = now + 15 * 60 * 1000; }
  if (attempt.count >= 3) {
    res.status(429).json({ error: "Too many requests. Please wait 15 minutes." });
    return;
  }
  attempt.count++;
  forgotPasswordAttemptMap.set(ip, attempt);

  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email.trim().toLowerCase())).limit(1);

  // Always respond the same to prevent user enumeration
  if (!user || !user.passwordHash) {
    res.json({ message: "If that email is registered, you'll receive a reset link shortly." });
    return;
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  await db.update(usersTable)
    .set({ passwordResetToken: tokenHash, passwordResetExpires: expires })
    .where(eq(usersTable.id, user.id));

  // Use the request host dynamically so the link always points to the correct domain
  const host = req.get("x-forwarded-host") ?? req.get("host") ?? "localhost";
  const proto = req.get("x-forwarded-proto") ?? req.protocol ?? "https";
  const appUrl = `${proto}://${host}`;
  const chatAppBase = process.env.CHAT_APP_BASE ?? "/chat-app";
  const resetUrl = `${appUrl}${chatAppBase}/reset-password?token=${rawToken}`;

  await sendPasswordResetEmail(user.email, resetUrl, user.displayName).catch((err) => {
    console.error("Failed to send password reset email:", err.message);
  });

  res.json({ message: "If that email is registered, you'll receive a reset link shortly." });
});

// POST /auth/reset-password
router.post("/auth/reset-password", async (req, res): Promise<void> => {
  const { token, password } = req.body;
  if (!token || typeof token !== "string") {
    res.status(400).json({ error: "Reset token is required" });
    return;
  }
  if (!password || typeof password !== "string" || password.length < 8) {
    res.status(400).json({ error: "Password must be at least 8 characters" });
    return;
  }

  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

  const [user] = await db.select().from(usersTable).where(eq(usersTable.passwordResetToken, tokenHash)).limit(1);

  if (!user) {
    res.status(400).json({ error: "Invalid or expired reset link. Please request a new one." });
    return;
  }

  if (!user.passwordResetExpires || user.passwordResetExpires < new Date()) {
    res.status(400).json({ error: "This reset link has expired. Please request a new one." });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);

  await db.update(usersTable)
    .set({ passwordHash, passwordResetToken: null, passwordResetExpires: null, forceLogoutAt: new Date() })
    .where(eq(usersTable.id, user.id));

  res.json({ message: "Password updated successfully. You can now log in." });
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

// POST /auth/change-password/request — send OTP to logged-in user's email
router.post("/auth/change-password/request", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.userId!)).limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  if (!user.passwordHash) {
    res.status(400).json({ error: "This account uses Google sign-in and doesn't have a password." });
    return;
  }

  const otp = generateOTP();
  const otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

  await db
    .update(usersTable)
    .set({ changePasswordOtp: otp, changePasswordOtpExpires: otpExpires })
    .where(eq(usersTable.id, req.userId!));

  await sendChangePasswordEmail(user.email, otp, user.displayName).catch((err) => {
    console.error("Failed to send change-password email:", err.message);
  });

  res.json({ success: true, message: "A 6-digit code has been sent to your email." });
});

// POST /auth/change-password/confirm — verify OTP and set new password
router.post("/auth/change-password/confirm", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const { code, newPassword } = req.body;
  if (!code || typeof code !== "string") {
    res.status(400).json({ error: "Verification code is required" });
    return;
  }
  if (!newPassword || typeof newPassword !== "string" || newPassword.length < 8) {
    res.status(400).json({ error: "New password must be at least 8 characters" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.userId!)).limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  if (!user.changePasswordOtp || user.changePasswordOtp !== code.trim()) {
    res.status(400).json({ error: "Invalid verification code" });
    return;
  }

  if (!user.changePasswordOtpExpires || user.changePasswordOtpExpires < new Date()) {
    res.status(400).json({ error: "Verification code has expired. Please request a new one." });
    return;
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);

  await db
    .update(usersTable)
    .set({
      passwordHash,
      changePasswordOtp: null,
      changePasswordOtpExpires: null,
      forceLogoutAt: new Date(),
    })
    .where(eq(usersTable.id, req.userId!));

  // Issue a fresh token so this session stays valid
  const newToken = signToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified,
  });

  res.json({ success: true, token: newToken, message: "Password changed successfully." });
});

// POST /auth/appeal — public endpoint for banned users to submit an appeal letter
router.post("/auth/appeal", async (req, res): Promise<void> => {
  const { email, letter } = req.body;
  if (!email || typeof email !== "string") {
    res.status(400).json({ error: "Email is required" });
    return;
  }
  if (!letter || typeof letter !== "string" || letter.trim().length < 10) {
    res.status(400).json({ error: "Please write a meaningful appeal (at least 10 characters)" });
    return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email.trim().toLowerCase())).limit(1);

  if (!user) {
    res.status(404).json({ error: "No account found with that email address" });
    return;
  }

  if (!user.isBanned) {
    res.status(400).json({ error: "This account is not currently banned" });
    return;
  }

  // Store appeal in reports table
  await db.insert(reportsTable).values({
    reporterId: user.id,
    reportedId: user.id,
    reason: "appeal",
    details: letter.trim(),
    status: "pending",
  });

  // Notify admin via email
  const adminEmailList = Array.from(ADMIN_EMAILS);
  for (const adminEmail of adminEmailList) {
    if (adminEmail.includes("@") && !adminEmail.startsWith("mez")) {
      await sendAppealNotificationEmail(adminEmail, user.email, user.username, letter.trim()).catch(() => {});
    }
  }

  res.json({ success: true, message: "Your appeal has been submitted. An admin will review it shortly." });
});

export default router;
