import { pgTable, text, serial, timestamp, boolean, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  username: text("username").notNull().unique(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash"),
  googleId: text("google_id").unique(),
  avatarUrl: text("avatar_url"),
  statusText: text("status_text"),
  isOnline: boolean("is_online").notNull().default(false),
  lastSeen: timestamp("last_seen", { withTimezone: true }),
  loginAttempts: text("login_attempts").notNull().default("0"),
  lockUntil: timestamp("lock_until", { withTimezone: true }),
  role: text("role").notNull().default("user"),
  isBanned: boolean("is_banned").notNull().default(false),
  banReason: text("ban_reason"),
  banExpiresAt: timestamp("ban_expires_at", { withTimezone: true }),
  isMuted: boolean("is_muted").notNull().default(false),
  muteExpiresAt: timestamp("mute_expires_at", { withTimezone: true }),
  emailVerified: boolean("email_verified").notNull().default(false),
  emailVerificationToken: text("email_verification_token"),
  emailVerificationExpires: timestamp("email_verification_expires", { withTimezone: true }),
  passwordResetToken: text("password_reset_token"),
  passwordResetExpires: timestamp("password_reset_expires", { withTimezone: true }),
  changePasswordOtp: text("change_password_otp"),
  changePasswordOtpExpires: timestamp("change_password_otp_expires", { withTimezone: true }),
  forceLogoutAt: timestamp("force_logout_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertUserSchema = createInsertSchema(usersTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  isOnline: true,
  lastSeen: true,
  loginAttempts: true,
  lockUntil: true,
  role: true,
  isBanned: true,
  banReason: true,
  banExpiresAt: true,
  isMuted: true,
  muteExpiresAt: true,
  emailVerified: true,
  emailVerificationToken: true,
  emailVerificationExpires: true,
  forceLogoutAt: true,
  changePasswordOtp: true,
  changePasswordOtpExpires: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;
