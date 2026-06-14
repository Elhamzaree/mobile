// Web stub — expo-sqlite uses .wasm which is unavailable in the web bundler.
// All functions are no-ops that return empty/null values.

export function initDb() {}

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

export function upsertConversation(_conv: Omit<LocalConversation, "id" | "updatedAt">) {}
export function getConversations(): LocalConversation[] { return []; }
export function insertMessage(_msg: LocalMessage) {}
export function getMessages(_friendId: number, _limit?: number, _beforeId?: number): LocalMessage[] { return []; }
export function markMessageDeleted(_messageId: number) {}
export function markMessageEdited(_messageId: number, _newContent: string) {}
export function setDraft(_friendId: number, _content: string) {}
export function getDraft(_friendId: number): string { return ""; }
export function getSetting(_key: string): string | null { return null; }
export function setSetting(_key: string, _value: string) {}
export function clearAllData() {}
