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

interface Friend {
  id: number;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  isOnline: boolean;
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
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isOnline = onlineUsers.has(fId) || friend?.isOnline;

  useEffect(() => {
    async function load() {
      try {
        const [friendData, msgs] = await Promise.all([
          apiFetch<Friend>(`/api/users/${fId}`),
          apiFetch<Message[]>(`/api/messages/${fId}?limit=50`),
        ]);
        setFriend(friendData);
        setMessages(msgs);
        setHasMore(msgs.length === 50);
      } catch (e) {
        Alert.alert("Error", "Failed to load chat");
      } finally {
        setLoading(false);
      }
    }
    load();
    return () => {
      apiFetch(`/api/messages/${fId}/read`, { method: "POST" }).catch(() => {});
    };
  }, [fId]);

  useEffect(() => {
    if (!socket) return;

    function onNewMessage(msg: Message) {
      if (
        (msg.senderId === fId && user?.id) ||
        (msg.senderId === user?.id)
      ) {
        setMessages((prev) => [msg, ...prev]);
        if (msg.senderId === fId) {
          apiFetch(`/api/messages/${fId}/read`, { method: "POST" }).catch(() => {});
        }
      }
    }

    function onEdited(msg: Message) {
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));
    }

    function onDeleted({ messageId }: { messageId: number }) {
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

    return () => {
      socket.off("new_message", onNewMessage);
      socket.off("message_edited", onEdited);
      socket.off("message_deleted", onDeleted);
      socket.off("typing", onTyping);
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
    setSending(true);
    setText("");
    if (socket) socket.emit("stop_typing", { toUserId: fId });
    try {
      await apiFetch(`/api/messages/${fId}`, {
        method: "POST",
        body: JSON.stringify({ content }),
      });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      setText(content);
      Alert.alert("Error", "Failed to send message");
    } finally {
      setSending(false);
    }
  }

  const renderItem = useCallback(
    ({ item }: { item: Message }) => (
      <MessageBubble message={item} isMine={item.senderId === user?.id} />
    ),
    [user?.id]
  );

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  if (loading) {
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
          {
            paddingTop: topPad + 8,
            backgroundColor: colors.background,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={colors.primary} />
        </TouchableOpacity>
        <Avatar
          uri={friend?.avatarUrl}
          name={friend?.displayName}
          size={38}
          online={!!isOnline}
        />
        <View style={styles.headerInfo}>
          <Text style={[styles.headerName, { color: colors.foreground }]} numberOfLines={1}>
            {friend?.displayName}
          </Text>
          <Text style={[styles.headerStatus, { color: isOnline ? "#22c55e" : colors.mutedForeground }]}>
            {isTyping ? "typing..." : isOnline ? "Online" : `@${friend?.username}`}
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior="padding"
        keyboardVerticalOffset={0}
      >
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
                <Text style={[styles.typingText, { color: colors.mutedForeground }]}>
                  typing...
                </Text>
              </View>
            ) : null
          }
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator color={colors.primary} style={{ padding: 12 }} />
            ) : null
          }
        />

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
            style={[
              styles.textInput,
              {
                color: colors.foreground,
                backgroundColor: colors.muted,
                borderColor: colors.border,
              },
            ]}
            placeholder="Message..."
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
              <Feather name="send" size={18} color={text.trim() ? "#fff" : colors.mutedForeground} />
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
