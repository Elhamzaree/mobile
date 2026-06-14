import { Feather } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ConversationItem,
  ConversationSummary,
} from "@/components/ConversationItem";
import { Avatar } from "@/components/Avatar";
import { useAuth } from "@/contexts/AuthContext";
import { useSocket } from "@/contexts/SocketContext";
import { useApi } from "@/hooks/useApi";
import { useColors } from "@/hooks/useColors";
import { upsertConversation } from "@/lib/localDb";

// Matches actual GET /api/groups response shape
interface Group {
  id: number;
  name: string;
  description: string | null;
  avatarUrl: string | null;
  memberCount: number;
  lastMessage: string | null;      // plain string, not an object
  lastMessageAt: string | null;
  createdAt: string;
}

export default function ChatsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { socket } = useSocket();
  const { apiFetch } = useApi();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");

  // Raw shape from GET /api/conversations
  interface ApiConversation {
    friendId: number;
    user: { id: number; displayName: string; username: string; avatarUrl: string | null; isOnline: boolean };
    lastMessage: string | null;        // plain string content
    lastMessageAt: string | null;
    lastMessageSenderId: number | null;
    unreadCount: number;
  }

  const { data: conversations = [], isLoading: loadingConvs } = useQuery<
    ConversationSummary[]
  >({
    queryKey: ["conversations"],
    queryFn: async () => {
      const raw = await apiFetch<ApiConversation[]>("/api/conversations");
      // Transform to ConversationSummary expected by ConversationItem
      const data: ConversationSummary[] = raw.map((c) => ({
        friendId: c.friendId,
        friend: c.user,
        lastMessage: c.lastMessage != null
          ? { content: c.lastMessage, createdAt: c.lastMessageAt!, senderId: c.lastMessageSenderId! }
          : null,
        unreadCount: c.unreadCount,
      }));
      // Cache to SQLite
      for (const c of data) {
        upsertConversation({
          friendId: c.friendId,
          friendDisplayName: c.friend.displayName,
          friendUsername: c.friend.username,
          friendAvatarUrl: c.friend.avatarUrl,
          lastMessageContent: c.lastMessage?.content ?? null,
          lastMessageSenderId: c.lastMessage?.senderId ?? null,
          lastMessageAt: c.lastMessage?.createdAt ?? null,
          unreadCount: c.unreadCount,
        });
      }
      return data;
    },
    enabled: !!user,
    refetchInterval: 30000,
  });

  const { data: groups = [], isLoading: loadingGroups } = useQuery<Group[]>({
    queryKey: ["groups"],
    queryFn: () => apiFetch("/api/groups"),
    enabled: !!user,
    refetchInterval: 60000,
  });

  useEffect(() => {
    if (!socket) return;
    const invalidate = () => {
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
      queryClient.invalidateQueries({ queryKey: ["groups"] });
    };
    socket.on("new_message", invalidate);
    socket.on("new_group_message", invalidate);
    socket.on("message_read", invalidate);
    return () => {
      socket.off("new_message", invalidate);
      socket.off("new_group_message", invalidate);
      socket.off("message_read", invalidate);
    };
  }, [socket, queryClient]);

  const q = search.toLowerCase();

  const filteredConvs = useMemo(
    () =>
      conversations.filter(
        (c) =>
          c.friend.displayName.toLowerCase().includes(q) ||
          c.friend.username.toLowerCase().includes(q)
      ),
    [conversations, q]
  );

  const filteredGroups = useMemo(
    () =>
      groups.filter((g) => g.name.toLowerCase().includes(q)),
    [groups, q]
  );

  const isLoading = loadingConvs || loadingGroups;
  const isEmpty = filteredConvs.length === 0 && filteredGroups.length === 0;

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  function timeAgo(dateStr: string) {
    const date = new Date(dateStr);
    const diff = Date.now() - date.getTime();
    const m = Math.floor(diff / 60000);
    const h = Math.floor(diff / 3600000);
    const d = Math.floor(diff / 86400000);
    if (m < 1) return "now";
    if (m < 60) return `${m}m`;
    if (h < 24) return `${h}h`;
    if (d < 7) return `${d}d`;
    return date.toLocaleDateString([], { month: "short", day: "numeric" });
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          { paddingTop: topPad + 12, backgroundColor: colors.background },
        ]}
      >
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Messages</Text>
        <TouchableOpacity
          onPress={() => router.push("/friends")}
          style={[styles.iconBtn, { backgroundColor: colors.muted }]}
        >
          <Feather name="user-plus" size={20} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <View
        style={[
          styles.searchWrap,
          { backgroundColor: colors.muted, borderColor: colors.border },
        ]}
      >
        <Feather name="search" size={16} color={colors.mutedForeground} />
        <TextInput
          style={[styles.searchInput, { color: colors.foreground }]}
          placeholder="Search messages..."
          placeholderTextColor={colors.mutedForeground}
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch("")}>
            <Feather name="x" size={16} color={colors.mutedForeground} />
          </TouchableOpacity>
        )}
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : isEmpty ? (
        <View style={styles.center}>
          <Feather name="message-circle" size={52} color={colors.border} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            {search ? "No results" : "No conversations yet"}
          </Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            {search ? "Try a different search" : "Add friends to start chatting"}
          </Text>
          {!search && (
            <TouchableOpacity
              style={[styles.addFriendBtn, { backgroundColor: colors.primary }]}
              onPress={() => router.push("/friends")}
            >
              <Text style={styles.addFriendText}>Add Friends</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={[...filteredConvs.map((c) => ({ type: "dm" as const, data: c })),
                 ...filteredGroups.map((g) => ({ type: "group" as const, data: g }))]}
          keyExtractor={(item) =>
            item.type === "dm"
              ? `dm-${(item.data as ConversationSummary).friendId}`
              : `group-${(item.data as Group).id}`
          }
          contentContainerStyle={[
            styles.list,
            {
              paddingBottom:
                insets.bottom + (Platform.OS === "web" ? 34 : 0),
            },
          ]}
          showsVerticalScrollIndicator={false}
          scrollEnabled
          ListHeaderComponent={
            filteredGroups.length > 0 && filteredConvs.length > 0
              ? null
              : undefined
          }
          renderItem={({ item }) => {
            if (item.type === "dm") {
              const conv = item.data as ConversationSummary;
              return (
                <ConversationItem
                  conversation={conv}
                  currentUserId={user!.id}
                  onPress={() => router.push(`/chat/${conv.friendId}`)}
                />
              );
            }
            // Group row
            const g = item.data as Group;
            return (
              <TouchableOpacity
                style={[styles.groupRow, { borderBottomColor: colors.border }]}
                onPress={() => router.push(`/group/${g.id}`)}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.groupAvatar,
                    { backgroundColor: colors.primary },
                  ]}
                >
                  <Feather name="users" size={22} color="#fff" />
                </View>
                <View style={styles.groupContent}>
                  <View style={styles.groupTopRow}>
                    <Text
                      style={[
                        styles.groupName,
                        { color: colors.foreground, fontFamily: "Inter_500Medium" },
                      ]}
                      numberOfLines={1}
                    >
                      {g.name}
                    </Text>
                    {g.lastMessageAt && (
                      <Text
                        style={[
                          styles.groupTime,
                          { color: colors.mutedForeground, fontFamily: "Inter_400Regular" },
                        ]}
                      >
                        {timeAgo(g.lastMessageAt)}
                      </Text>
                    )}
                  </View>
                  <View style={styles.groupBottomRow}>
                    <Text
                      style={[
                        styles.groupPreview,
                        {
                          color: colors.mutedForeground,
                          fontFamily: "Inter_400Regular",
                          flex: 1,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {g.lastMessage ?? `${g.memberCount} members`}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  headerTitle: { fontSize: 28, fontFamily: "Inter_700Bold" },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_600SemiBold" },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    paddingHorizontal: 32,
  },
  addFriendBtn: {
    marginTop: 8,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  addFriendText: {
    color: "#fff",
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  list: { paddingTop: 4 },
  groupRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  groupAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  groupContent: { flex: 1, gap: 4 },
  groupTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  groupBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  groupName: { fontSize: 16, flex: 1 },
  groupTime: { fontSize: 12 },
  groupPreview: { fontSize: 14 },
  badge: {
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  badgeText: { fontSize: 11, fontFamily: "Inter_700Bold" },
});
