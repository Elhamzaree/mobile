import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar } from "@/components/Avatar";
import { Message, MessageBubble } from "@/components/MessageBubble";
import { useAuth } from "@/contexts/AuthContext";
import { useSocket } from "@/contexts/SocketContext";
import { useApi } from "@/hooks/useApi";
import { useColors } from "@/hooks/useColors";
import {
  getDraft,
  getMessages,
  insertMessage,
  markMessageDeleted,
  markMessageEdited,
  setDraft,
  upsertConversation,
} from "@/lib/localDb";

interface Friend {
  id: number;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  isOnline: boolean;
}

function apiMsgToLocal(msg: Message & { senderId: number }, fId: number) {
  return {
    id: msg.id,
    friendId: fId,
    senderId: msg.senderId,
    content: msg.content,
    isEdited: msg.isEdited ?? false,
    isDeleted: msg.isDeleted ?? false,
    status: (msg.status as string) ?? "sent",
    createdAt: msg.createdAt,
  };
}

function localToMsg(r: ReturnType<typeof getMessages>[0]): Message {
  return {
    id: r.id,
    senderId: r.senderId,
    content: r.content,
    isEdited: r.isEdited,
    isDeleted: r.isDeleted,
    messageType: "text",
    status: r.status as "sent" | "delivered" | "read" | undefined,
    createdAt: r.createdAt,
  };
}

export default function ChatScreen() {
  const { friendId } = useLocalSearchParams<{ friendId: string }>();
  const fId = Number(friendId);
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { socket, onlineUsers } = useSocket();
  const { apiFetch } = useApi();

  const [friend, setFriend] = useState<Friend | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [isTyping, setIsTyping] = useState(false);

  // Edit/reply state
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);

  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<TextInput>(null);

  const isOnline = onlineUsers.has(fId) || friend?.isOnline;

  // Load from SQLite first, then sync from API
  useEffect(() => {
    const localRows = getMessages(fId, 50);
    if (localRows.length > 0) {
      setMessages(localRows.map((r) => localToMsg(r)));
      setLoading(false);
    }

    async function syncFromApi() {
      try {
        const [friendData, apiMsgs] = await Promise.all([
          apiFetch<Friend>(`/api/users/${fId}`),
          apiFetch<Message[]>(`/api/messages/${fId}?limit=50`),
        ]);
        setFriend(friendData);
        for (const m of apiMsgs) {
          insertMessage(apiMsgToLocal(m, fId));
        }
        if (apiMsgs.length > 0) {
          const last = apiMsgs[0];
          upsertConversation({
            friendId: fId,
            friendDisplayName: friendData.displayName,
            friendUsername: friendData.username,
            friendAvatarUrl: friendData.avatarUrl,
            lastMessageContent: last.content,
            lastMessageSenderId: last.senderId,
            lastMessageAt: last.createdAt,
            unreadCount: 0,
          });
        }
        setMessages(apiMsgs);
        setHasMore(apiMsgs.length === 50);
      } catch {
        if (localRows.length === 0) {
          Alert.alert("Error", "Failed to load chat");
        }
      } finally {
        setLoading(false);
      }
    }
    syncFromApi();

    const savedDraft = getDraft(fId);
    if (savedDraft) setText(savedDraft);

    return () => {
      apiFetch(`/api/messages/${fId}/read`, { method: "POST" }).catch(() => {});
    };
  }, [fId]);

  // Save draft on text change
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!editingMessage) setDraft(fId, text);
    }, 500);
    return () => clearTimeout(timer);
  }, [text, fId, editingMessage]);

  // Socket event listeners
  useEffect(() => {
    if (!socket) return;

    function onNewMessage(payload: { message: Message & { receiverId?: number } } | (Message & { receiverId?: number })) {
      const msg = "message" in payload && payload.message ? payload.message : payload as Message & { receiverId?: number };
      const isRelevant =
        msg.senderId === fId ||
        (msg.senderId === user?.id && msg.receiverId === fId);
      if (isRelevant) {
        insertMessage(apiMsgToLocal(msg, fId));
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [{ ...msg } as Message, ...prev];
        });
        if (msg.senderId === fId) {
          apiFetch(`/api/messages/${fId}/read`, { method: "POST" }).catch(() => {});
        }
      }
    }

    function onEdited(payload: { message: Message } | Message) {
      const msg = "message" in payload && payload.message ? payload.message : payload as Message;
      markMessageEdited(msg.id, msg.content);
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...msg } as Message : m)));
    }

    function onDeleted({ messageId }: { messageId: number }) {
      markMessageDeleted(messageId);
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, isDeleted: true } : m))
      );
    }

    function onTyping({ userId, isTyping: t }: { userId: number; isTyping: boolean }) {
      if (userId === fId) setIsTyping(t);
    }

    socket.on("new_message", onNewMessage);
    socket.on("message_edited", onEdited);
    socket.on("message_deleted", onDeleted);
    socket.on("typing", onTyping);
    socket.on("stop_typing", ({ userId }: { userId: number }) => {
      if (userId === fId) setIsTyping(false);
    });

    return () => {
      socket.off("new_message", onNewMessage);
      socket.off("message_edited", onEdited);
      socket.off("message_deleted", onDeleted);
      socket.off("typing", onTyping);
      socket.off("stop_typing");
    };
  }, [socket, fId, user?.id]);

  async function loadMore() {
    if (loadingMore || !hasMore || messages.length === 0) return;
    setLoadingMore(true);
    try {
      const oldest = messages[messages.length - 1];
      const older = await apiFetch<Message[]>(
        `/api/messages/${fId}?limit=50&before=${oldest.id}`
      );
      if (older.length === 0) {
        setHasMore(false);
      } else {
        for (const m of older) insertMessage(apiMsgToLocal(m, fId));
        setMessages((prev) => [...prev, ...older]);
        setHasMore(older.length === 50);
      }
    } finally {
      setLoadingMore(false);
    }
  }

  function handleTextChange(val: string) {
    setText(val);
    if (socket) {
      socket.emit("typing", { toUserId: fId, isTyping: true });
      if (typingTimer.current) clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => {
        socket.emit("stop_typing", { toUserId: fId });
      }, 2000);
    }
  }

  async function handleSend() {
    const content = text.trim();
    if (!content || sending) return;

    // Edit mode
    if (editingMessage) {
      setSending(true);
      setText("");
      setEditingMessage(null);
      try {
        const updated = await apiFetch<Message>(`/api/messages/single/${editingMessage.id}`, {
          method: "PATCH",
          body: JSON.stringify({ content }),
        });
        markMessageEdited(updated.id, updated.content);
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? { ...updated } : m)));
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {
        setText(content);
        Alert.alert("Error", "Failed to edit message");
      } finally {
        setSending(false);
      }
      return;
    }

    // Send new message (optionally with reply)
    setSending(true);
    setText("");
    setDraft(fId, "");
    setReplyingTo(null);
    if (socket) socket.emit("stop_typing", { toUserId: fId });
    try {
      const body: Record<string, unknown> = { content };
      if (replyingTo) body.replyToMessageId = replyingTo.id;
      const sent = await apiFetch<Message>(`/api/messages/${fId}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      insertMessage(apiMsgToLocal(sent, fId));
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      setText(content);
      Alert.alert("Error", "Failed to send message");
    } finally {
      setSending(false);
    }
  }

  function handleEditMessage(msg: Message) {
    setEditingMessage(msg);
    setReplyingTo(null);
    setText(msg.content);
    setTimeout(() => inputRef.current?.focus(), 100);
  }

  function handleReplyMessage(msg: Message) {
    setReplyingTo(msg);
    setEditingMessage(null);
    setTimeout(() => inputRef.current?.focus(), 100);
  }

  async function handleDeleteMessage(msg: Message) {
    try {
      await apiFetch(`/api/messages/single/${msg.id}?forBoth=true`, { method: "DELETE" });
      markMessageDeleted(msg.id);
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, isDeleted: true } : m)));
    } catch {
      Alert.alert("Error", "Failed to delete message");
    }
  }

  function cancelEdit() {
    setEditingMessage(null);
    setText(getDraft(fId));
  }

  function cancelReply() {
    setReplyingTo(null);
  }

  const renderItem = useCallback(
    ({ item }: { item: Message }) => (
      <MessageBubble
        message={item}
        isMine={item.senderId === user?.id}
        onEdit={handleEditMessage}
        onDelete={handleDeleteMessage}
        onReply={handleReplyMessage}
      />
    ),
    [user?.id]
  );

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  if (loading && messages.length === 0) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          { paddingTop: topPad + 8, backgroundColor: colors.background, borderBottomColor: colors.border },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={colors.primary} />
        </TouchableOpacity>
        <Avatar uri={friend?.avatarUrl} name={friend?.displayName} size={38} online={!!isOnline} />
        <View style={styles.headerInfo}>
          <Text style={[styles.headerName, { color: colors.foreground }]} numberOfLines={1}>
            {friend?.displayName}
          </Text>
          <Text
            style={[
              styles.headerStatus,
              { color: isTyping ? colors.primary : isOnline ? "#22c55e" : colors.mutedForeground },
            ]}
          >
            {isTyping ? "typing..." : isOnline ? "Online" : `@${friend?.username}`}
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={0}>
        <FlatList
          data={messages}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          inverted
          contentContainerStyle={styles.messageList}
          onEndReached={loadMore}
          onEndReachedThreshold={0.3}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          scrollEnabled={!!messages.length}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            isTyping ? (
              <View style={styles.typingRow}>
                <Text style={[styles.typingText, { color: colors.mutedForeground }]}>typing...</Text>
              </View>
            ) : null
          }
          ListFooterComponent={
            loadingMore ? <ActivityIndicator color={colors.primary} style={{ padding: 12 }} /> : null
          }
        />

        {/* Edit/Reply bar */}
        {(editingMessage || replyingTo) && (
          <View style={[styles.contextBar, { backgroundColor: colors.muted, borderTopColor: colors.border }]}>
            <View style={styles.contextContent}>
              <Feather name={editingMessage ? "edit-2" : "corner-up-left"} size={14} color={colors.primary} />
              <Text style={[styles.contextLabel, { color: colors.primary }]}>
                {editingMessage ? "Editing message" : `Replying to ${friend?.displayName}`}
              </Text>
            </View>
            <TouchableOpacity onPress={editingMessage ? cancelEdit : cancelReply}>
              <Feather name="x" size={18} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>
        )}

        <View
          style={[
            styles.inputBar,
            {
              paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 8),
              borderTopColor: colors.border,
              backgroundColor: colors.background,
            },
          ]}
        >
          <TextInput
            ref={inputRef}
            style={[
              styles.textInput,
              { color: colors.foreground, backgroundColor: colors.muted, borderColor: colors.border },
            ]}
            placeholder={editingMessage ? "Edit message..." : "Message..."}
            placeholderTextColor={colors.mutedForeground}
            value={text}
            onChangeText={handleTextChange}
            multiline
            maxLength={2000}
          />
          <TouchableOpacity
            style={[
              styles.sendBtn,
              {
                backgroundColor: text.trim() ? colors.primary : colors.muted,
                opacity: sending ? 0.6 : 1,
              },
            ]}
            onPress={handleSend}
            disabled={!text.trim() || sending}
          >
            {sending ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Feather name={editingMessage ? "check" : "send"} size={18} color={text.trim() ? "#fff" : colors.mutedForeground} />
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  backBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  headerInfo: { flex: 1 },
  headerName: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  headerStatus: { fontSize: 12, fontFamily: "Inter_400Regular" },
  messageList: { paddingVertical: 12, gap: 4 },
  typingRow: { paddingHorizontal: 16, paddingVertical: 4 },
  typingText: { fontSize: 13, fontStyle: "italic", fontFamily: "Inter_400Regular" },
  contextBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  contextContent: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6 },
  contextLabel: { fontSize: 13, fontFamily: "Inter_500Medium", flex: 1 },
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  textInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === "ios" ? 10 : 8,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    maxHeight: 120,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
});
