import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar } from "@/components/Avatar";
import { useAuth } from "@/contexts/AuthContext";
import { useSocket } from "@/contexts/SocketContext";
import { useApi } from "@/hooks/useApi";
import { useColors } from "@/hooks/useColors";

interface GroupMessage {
  id: number;
  groupId: number;
  senderId: number;
  content: string;
  createdAt: string;
  isEdited?: boolean;
  isDeleted?: boolean;
  sender: { id: number; displayName: string; avatarUrl: string | null };
}

interface Member {
  id: number;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  isOnline: boolean;
  role: string;
}

interface Group {
  id: number;
  name: string;
  description: string | null;
  avatarUrl: string | null;
  isAnnouncement: boolean;
  createdBy: number;
  members: Member[];
  createdAt: string;
}

export default function GroupChatScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const gId = Number(groupId);
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { socket } = useSocket();
  const { apiFetch } = useApi();

  const [group, setGroup] = useState<Group | null>(null);
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const [grp, msgs] = await Promise.all([
          apiFetch<Group>(`/api/groups/${gId}`),
          apiFetch<GroupMessage[]>(`/api/groups/${gId}/messages?limit=50`),
        ]);
        setGroup(grp);
        setMessages(msgs);
      } catch {
        Alert.alert("Error", "Failed to load group chat");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [gId]);

  useEffect(() => {
    if (!socket) return;

    // Backend emits: { message: formattedGroupMessage }
    function onNewGroupMessage(payload: { message: GroupMessage } | GroupMessage) {
      const msg = "message" in payload && payload.message ? payload.message : payload as GroupMessage;
      if (msg.groupId === gId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [{ ...msg }, ...prev];
        });
      }
    }

    socket.on("new_group_message", onNewGroupMessage);
    return () => {
      socket.off("new_group_message", onNewGroupMessage);
    };
  }, [socket, gId]);

  async function handleSend() {
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    setText("");
    try {
      await apiFetch(`/api/groups/${gId}/messages`, {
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

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const renderItem = useCallback(
    ({ item }: { item: GroupMessage }) => {
      const isMine = item.senderId === user?.id;
      const time = new Date(item.createdAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      return (
        <View style={[styles.msgRow, isMine ? styles.msgMine : styles.msgTheirs]}>
          {!isMine && (
            <Avatar uri={item.sender.avatarUrl} name={item.sender.displayName} size={30} />
          )}
          <View style={styles.msgContent}>
            {!isMine && (
              <Text style={[styles.senderName, { color: colors.primary }]}>
                {item.sender.displayName}
              </Text>
            )}
            <View
              style={[
                styles.bubble,
                {
                  backgroundColor: isMine ? colors.bubble : colors.bubbleReceived,
                  borderBottomRightRadius: isMine ? 4 : 18,
                  borderBottomLeftRadius: isMine ? 18 : 4,
                },
              ]}
            >
              <Text
                style={[
                  styles.msgText,
                  {
                    color: isMine ? colors.bubbleForeground : colors.bubbleReceivedForeground,
                  },
                ]}
              >
                {item.isDeleted ? "🚫 Deleted" : item.content}
              </Text>
            </View>
            <Text style={[styles.msgTime, { color: colors.mutedForeground }]}>{time}</Text>
          </View>
        </View>
      );
    },
    [user?.id, colors]
  );

  if (loading) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          { paddingTop: topPad + 8, backgroundColor: colors.background, borderBottomColor: colors.border },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={colors.primary} />
        </TouchableOpacity>
        <Avatar uri={group?.avatarUrl} name={group?.name} size={38} />
        <View style={styles.headerInfo}>
          <Text style={[styles.headerName, { color: colors.foreground }]} numberOfLines={1}>
            {group?.name}
          </Text>
          <Text style={[styles.headerSub, { color: colors.mutedForeground }]}>
            {group?.members?.length ?? "..."} members
          </Text>
        </View>
        {/* Members button */}
        <TouchableOpacity
          style={[styles.membersBtn, { backgroundColor: colors.muted }]}
          onPress={() => setShowMembers(true)}
        >
          <Feather name="users" size={18} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {/* Messages */}
      <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={0}>
        <FlatList
          data={messages}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          inverted
          contentContainerStyle={styles.list}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          scrollEnabled={!!messages.length}
          showsVerticalScrollIndicator={false}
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
              { color: colors.foreground, backgroundColor: colors.muted, borderColor: colors.border },
            ]}
            placeholder="Message group..."
            placeholderTextColor={colors.mutedForeground}
            value={text}
            onChangeText={setText}
            multiline
            maxLength={2000}
          />
          <TouchableOpacity
            style={[
              styles.sendBtn,
              { backgroundColor: text.trim() ? colors.primary : colors.muted, opacity: sending ? 0.6 : 1 },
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

      {/* Members modal */}
      <Modal
        visible={showMembers}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowMembers(false)}
      >
        <View style={[styles.modalContainer, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
              Members ({group?.members?.length ?? 0})
            </Text>
            <TouchableOpacity onPress={() => setShowMembers(false)} style={styles.modalClose}>
              <Feather name="x" size={22} color={colors.foreground} />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.membersList}>
            {group?.members?.map((member) => (
              <View key={member.id} style={[styles.memberRow, { borderBottomColor: colors.border }]}>
                <Avatar uri={member.avatarUrl} name={member.displayName} size={42} online={member.isOnline} />
                <View style={styles.memberInfo}>
                  <Text style={[styles.memberName, { color: colors.foreground }]}>{member.displayName}</Text>
                  <Text style={[styles.memberUsername, { color: colors.mutedForeground }]}>@{member.username}</Text>
                </View>
                {member.role === "admin" && (
                  <View style={[styles.roleBadge, { backgroundColor: colors.primary + "22" }]}>
                    <Text style={[styles.roleText, { color: colors.primary }]}>Admin</Text>
                  </View>
                )}
                {member.role === "moderator" && (
                  <View style={[styles.roleBadge, { backgroundColor: "#f59e0b22" }]}>
                    <Text style={[styles.roleText, { color: "#f59e0b" }]}>Mod</Text>
                  </View>
                )}
                {member.isOnline && (
                  <View style={styles.onlineDot} />
                )}
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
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
  headerSub: { fontSize: 12, fontFamily: "Inter_400Regular" },
  membersBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  list: { paddingVertical: 12, gap: 8 },
  msgRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    gap: 8,
  },
  msgMine: { justifyContent: "flex-end" },
  msgTheirs: { justifyContent: "flex-start" },
  msgContent: { maxWidth: "75%", gap: 2 },
  senderName: { fontSize: 12, fontFamily: "Inter_600SemiBold", marginLeft: 4 },
  bubble: {
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  msgText: { fontSize: 15, fontFamily: "Inter_400Regular", lineHeight: 21 },
  msgTime: { fontSize: 10, fontFamily: "Inter_400Regular", marginLeft: 4 },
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
  // Modal
  modalContainer: { flex: 1 },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalTitle: { fontSize: 18, fontFamily: "Inter_600SemiBold" },
  modalClose: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  membersList: { paddingVertical: 8 },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  memberInfo: { flex: 1 },
  memberName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  memberUsername: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 1 },
  roleBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  roleText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  onlineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#22c55e",
  },
});
