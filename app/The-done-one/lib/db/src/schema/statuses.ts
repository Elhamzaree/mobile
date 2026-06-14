import { pgTable, serial, integer, text, boolean, timestamp } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const statusesTable = pgTable("statuses", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  type: text("type").notNull().default("text"), // 'text' | 'image' | 'video'
  mediaUrl: text("media_url"),
  thumbnailUrl: text("thumbnail_url"),
  textContent: text("text_content"),
  bgColor: text("bg_color").notNull().default("#6366f1"),
  caption: text("caption"),
  privacy: text("privacy").notNull().default("friends"), // 'public' | 'friends'
  viewCount: integer("view_count").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const statusViewsTable = pgTable("status_views", {
  id: serial("id").primaryKey(),
  statusId: integer("status_id").notNull().references(() => statusesTable.id, { onDelete: "cascade" }),
  viewerId: integer("viewer_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  viewedAt: timestamp("viewed_at", { withTimezone: true }).notNull().defaultNow(),
});

export const statusReactionsTable = pgTable("status_reactions", {
  id: serial("id").primaryKey(),
  statusId: integer("status_id").notNull().references(() => statusesTable.id, { onDelete: "cascade" }),
  userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  emoji: text("emoji").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const statusMutesTable = pgTable("status_mutes", {
  id: serial("id").primaryKey(),
  muterId: integer("muter_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  mutedUserId: integer("muted_user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Status = typeof statusesTable.$inferSelect;
export type StatusView = typeof statusViewsTable.$inferSelect;
export type StatusReaction = typeof statusReactionsTable.$inferSelect;
export type StatusMute = typeof statusMutesTable.$inferSelect;
