import { Platform } from "react-native";

// expo-sqlite uses SharedArrayBuffer which is only available on native.
// On web, all functions are no-ops or return empty arrays.
const isNative = Platform.OS !== "web";

let _db: import("expo-sqlite").SQLiteDatabase | null = null;

function getDb() {
  if (!isNative) return null;
  if (!_db) {
    const SQLite = require("expo-sqlite");
    _db = SQLite.openDatabaseSync("elhamchat.db");
  }
  return _db;
}

export function initDb() {
  if (!isNative) return;
  const db = getDb()!;
  db.execSync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY,
      friend_id INTEGER NOT NULL UNIQUE,
      friend_display_name TEXT NOT NULL,
      friend_username TEXT NOT NULL,
      friend_avatar_url TEXT,
      last_message_content TEXT,
      last_message_sender_id INTEGER,
      last_message_at TEXT,
      unread_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY,
      friend_id INTEGER NOT NULL,
      sender_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      is_edited INTEGER NOT NULL DEFAULT 0,
      is_deleted INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'sent',
      created_at TEXT NOT NULL,
      synced INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS drafts (
      friend_id INTEGER PRIMARY KEY,
      content TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_messages_friend ON messages (friend_id, created_at DESC);
  `);
}

export interface LocalMessage {
  id: number;
  friendId: number;
  senderId: number;
  content: string;
  isEdited: boolean;
  isDeleted: boolean;
  status: string;
  createdAt: string;
}

export interface LocalConversation {
  id: number;
  friendId: number;
  friendDisplayName: string;
  friendUsername: string;
  friendAvatarUrl: string | null;
  lastMessageContent: string | null;
  lastMessageSenderId: number | null;
  lastMessageAt: string | null;
  unreadCount: number;
  updatedAt: string;
}

export function upsertConversation(
  conv: Omit<LocalConversation, "id" | "updatedAt">
) {
  if (!isNative) return;
  const db = getDb()!;
  db.runSync(
    `INSERT INTO conversations
       (friend_id, friend_display_name, friend_username, friend_avatar_url,
        last_message_content, last_message_sender_id, last_message_at, unread_count, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT (friend_id) DO UPDATE SET
       friend_display_name = excluded.friend_display_name,
       friend_username = excluded.friend_username,
       friend_avatar_url = excluded.friend_avatar_url,
       last_message_content = excluded.last_message_content,
       last_message_sender_id = excluded.last_message_sender_id,
       last_message_at = excluded.last_message_at,
       unread_count = excluded.unread_count,
       updated_at = datetime('now')`,
    [
      conv.friendId,
      conv.friendDisplayName,
      conv.friendUsername,
      conv.friendAvatarUrl ?? null,
      conv.lastMessageContent ?? null,
      conv.lastMessageSenderId ?? null,
      conv.lastMessageAt ?? null,
      conv.unreadCount,
    ]
  );
}

export function getConversations(): LocalConversation[] {
  if (!isNative) return [];
  const db = getDb()!;
  const rows = db.getAllSync(
    `SELECT * FROM conversations ORDER BY last_message_at DESC, updated_at DESC`
  ) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: r.id as number,
    friendId: r.friend_id as number,
    friendDisplayName: r.friend_display_name as string,
    friendUsername: r.friend_username as string,
    friendAvatarUrl: r.friend_avatar_url as string | null,
    lastMessageContent: r.last_message_content as string | null,
    lastMessageSenderId: r.last_message_sender_id as number | null,
    lastMessageAt: r.last_message_at as string | null,
    unreadCount: r.unread_count as number,
    updatedAt: r.updated_at as string,
  }));
}

export function insertMessage(msg: LocalMessage) {
  if (!isNative) return;
  const db = getDb()!;
  db.runSync(
    `INSERT OR REPLACE INTO messages
       (id, friend_id, sender_id, content, is_edited, is_deleted, status, created_at, synced)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [
      msg.id,
      msg.friendId,
      msg.senderId,
      msg.content,
      msg.isEdited ? 1 : 0,
      msg.isDeleted ? 1 : 0,
      msg.status,
      msg.createdAt,
    ]
  );
}

export function getMessages(friendId: number, limit = 50, beforeId?: number): LocalMessage[] {
  if (!isNative) return [];
  const db = getDb()!;
  const rows = beforeId
    ? (db.getAllSync(
        `SELECT * FROM messages WHERE friend_id = ? AND id < ? ORDER BY id DESC LIMIT ?`,
        [friendId, beforeId, limit]
      ) as Record<string, unknown>[])
    : (db.getAllSync(
        `SELECT * FROM messages WHERE friend_id = ? ORDER BY id DESC LIMIT ?`,
        [friendId, limit]
      ) as Record<string, unknown>[]);

  return rows.map((r) => ({
    id: r.id as number,
    friendId: r.friend_id as number,
    senderId: r.sender_id as number,
    content: r.content as string,
    isEdited: (r.is_edited as number) === 1,
    isDeleted: (r.is_deleted as number) === 1,
    status: r.status as string,
    createdAt: r.created_at as string,
  }));
}

export function markMessageDeleted(messageId: number) {
  if (!isNative) return;
  const db = getDb()!;
  db.runSync(`UPDATE messages SET is_deleted = 1 WHERE id = ?`, [messageId]);
}

export function markMessageEdited(messageId: number, newContent: string) {
  if (!isNative) return;
  const db = getDb()!;
  db.runSync(`UPDATE messages SET content = ?, is_edited = 1 WHERE id = ?`, [newContent, messageId]);
}

export function setDraft(friendId: number, content: string) {
  if (!isNative) return;
  const db = getDb()!;
  if (content) {
    db.runSync(
      `INSERT OR REPLACE INTO drafts (friend_id, content, updated_at) VALUES (?, ?, datetime('now'))`,
      [friendId, content]
    );
  } else {
    db.runSync(`DELETE FROM drafts WHERE friend_id = ?`, [friendId]);
  }
}

export function getDraft(friendId: number): string {
  if (!isNative) return "";
  const db = getDb()!;
  const row = db.getFirstSync(`SELECT content FROM drafts WHERE friend_id = ?`, [friendId]) as
    | { content: string }
    | null;
  return row?.content ?? "";
}

export function getSetting(key: string): string | null {
  if (!isNative) return null;
  const db = getDb()!;
  const row = db.getFirstSync(`SELECT value FROM settings WHERE key = ?`, [key]) as
    | { value: string }
    | null;
  return row?.value ?? null;
}

export function setSetting(key: string, value: string) {
  if (!isNative) return;
  const db = getDb()!;
  db.runSync(
    `INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)`,
    [key, value]
  );
}

export function clearAllData() {
  if (!isNative) return;
  const db = getDb()!;
  db.execSync(`
    DELETE FROM conversations;
    DELETE FROM messages;
    DELETE FROM drafts;
    DELETE FROM settings;
  `);
}
