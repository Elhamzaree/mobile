import { Feather } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React, { useState } from "react";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar } from "@/components/Avatar";
import { useAuth } from "@/contexts/AuthContext";
import { useApi } from "@/hooks/useApi";
import { useColors } from "@/hooks/useColors";

type Tab = "friends" | "requests" | "search";

interface Friend { id: number; displayName: string; username: string; avatarUrl: string | null; isOnline: boolean; }
interface FriendEntry { friend: Friend; friendshipId: number; }
interface FriendRequest { id: number; sender?: Friend; receiver?: Friend; status: string; createdAt: string; }
interface SearchUser { id: number; displayName: string; username: string; avatarUrl: string | null; }

export default function FriendsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { apiFetch } = useApi();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("friends");
  const [searchQ, setSearchQ] = useState("");
  const [searchResults, setSearchResults] = useState<SearchUser[]>([]);
  const [searching, setSearching] = useState(false);

  const { data: friends = [], isLoading: loadingFriends } = useQuery<FriendEntry[]>({
    queryKey: ["friends"],
    queryFn: () => apiFetch("/api/friends"),
    enabled: !!user,
  });

  const { data: incoming = [] } = useQuery<FriendRequest[]>({
    queryKey: ["friend-requests-in"],
    queryFn: () => apiFetch("/api/friends/requests/incoming"),
    enabled: !!user,
  });

  const { data: outgoing = [] } = useQuery<FriendRequest[]>({
    queryKey: ["friend-requests-out"],
    queryFn: () => apiFetch("/api/friends/requests/outgoing"),
    enabled: !!user,
  });

  const acceptMut = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/friends/requests/${id}/accept`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["friends"] });
      queryClient.invalidateQueries({ queryKey: ["friend-requests-in"] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
  });

  const rejectMut = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/friends/requests/${id}/reject`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["friend-requests-in"] }),
  });

  const cancelMut = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/friends/requests/${id}/cancel`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["friend-requests-out"] }),
  });

  const sendMut = useMutation({
    mutationFn: (userId: number) =>
      apiFetch("/api/friends/requests", { method: "POST", body: JSON.stringify({ receiverId: userId }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["friend-requests-out"] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
    onError: (e: unknown) => {
      Alert.alert("Error", e instanceof Error ? e.message : "Failed to send request");
    },
  });

  const removeMut = useMutation({
    mutationFn: (friendId: number) =>
      apiFetch(`/api/friends/${friendId}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["friends"] });
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
  });

  async function doSearch() {
    if (!searchQ.trim()) return;
    setSearching(true);
    try {
      const results = await apiFetch<SearchUser[]>(`/api/users/search?q=${encodeURIComponent(searchQ.trim())}`);
      setSearchResults(results.filter((u) => u.id !== user?.id));
    } finally {
      setSearching(false);
    }
  }

  const friendIds = new Set(friends.map((f) => f.friend.id));
  const outIds = new Set(outgoing.map((r) => r.receiver?.id));

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const pendingCount = incoming.length;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 8, backgroundColor: colors.background }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={colors.primary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Friends</Text>
      </View>

      <View style={[styles.tabBar, { borderBottomColor: colors.border }]}>
        {(["friends", "requests", "search"] as Tab[]).map((t) => (
          <TouchableOpacity
            key={t}
            style={[styles.tab, tab === t && { borderBottomColor: colors.primary, borderBottomWidth: 2 }]}
            onPress={() => setTab(t)}
          >
            <Text style={[styles.tabText, { color: tab === t ? colors.primary : colors.mutedForeground }]}>
              {t === "friends" ? `Friends${friends.length ? ` (${friends.length})` : ""}` :
               t === "requests" ? `Requests${pendingCount ? ` (${pendingCount})` : ""}` :
               "Search"}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === "friends" && (
        loadingFriends ? (
          <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
        ) : friends.length === 0 ? (
          <View style={styles.center}>
            <Feather name="users" size={48} color={colors.border} />
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>No friends yet</Text>
            <TouchableOpacity onPress={() => setTab("search")}>
              <Text style={{ color: colors.primary, fontFamily: "Inter_600SemiBold", fontSize: 14 }}>Search people</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={friends}
            keyExtractor={(f) => String(f.friend.id)}
            scrollEnabled={!!friends.length}
            contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 0) }]}
            renderItem={({ item: { friend, friendshipId } }) => (
              <View style={[styles.personRow, { borderBottomColor: colors.border }]}>
                <Avatar uri={friend.avatarUrl} name={friend.displayName} size={46} online={friend.isOnline} />
                <View style={styles.personInfo}>
                  <Text style={[styles.personName, { color: colors.foreground }]}>{friend.displayName}</Text>
                  <Text style={[styles.personSub, { color: colors.mutedForeground }]}>@{friend.username}</Text>
                </View>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: colors.primary }]}
                  onPress={() => router.push(`/chat/${friend.id}`)}
                >
                  <Feather name="message-circle" size={16} color="#fff" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: colors.muted }]}
                  onPress={() =>
                    Alert.alert("Remove Friend", `Remove ${friend.displayName}?`, [
                      { text: "Cancel", style: "cancel" },
                      { text: "Remove", style: "destructive", onPress: () => removeMut.mutate(friend.id) },
                    ])
                  }
                >
                  <Feather name="user-minus" size={16} color={colors.destructive} />
                </TouchableOpacity>
              </View>
            )}
          />
        )
      )}

      {tab === "requests" && (
        <FlatList
          data={[...incoming, ...outgoing]}
          keyExtractor={(r) => `req-${r.id}`}
          scrollEnabled={!!(incoming.length + outgoing.length)}
          ListEmptyComponent={
            <View style={styles.center}>
              <Feather name="bell" size={48} color={colors.border} />
              <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>No pending requests</Text>
            </View>
          }
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 0) }]}
          renderItem={({ item }) => {
            const isIncoming = !!(item as FriendRequest).sender;
            const person = isIncoming ? (item as any).sender : (item as any).receiver;
            return (
              <View style={[styles.personRow, { borderBottomColor: colors.border }]}>
                <Avatar uri={person?.avatarUrl} name={person?.displayName} size={46} />
                <View style={styles.personInfo}>
                  <Text style={[styles.personName, { color: colors.foreground }]}>{person?.displayName}</Text>
                  <Text style={[styles.personSub, { color: colors.mutedForeground }]}>
                    {isIncoming ? "Wants to be friends" : "Request sent"}
                  </Text>
                </View>
                {isIncoming ? (
                  <View style={styles.reqBtns}>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: colors.primary }]}
                      onPress={() => acceptMut.mutate(item.id)}
                    >
                      <Feather name="check" size={16} color="#fff" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: colors.muted }]}
                      onPress={() => rejectMut.mutate(item.id)}
                    >
                      <Feather name="x" size={16} color={colors.destructive} />
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: colors.muted }]}
                    onPress={() => cancelMut.mutate(item.id)}
                  >
                    <Feather name="x" size={16} color={colors.mutedForeground} />
                  </TouchableOpacity>
                )}
              </View>
            );
          }}
        />
      )}

      {tab === "search" && (
        <View style={styles.flex}>
          <View style={[styles.searchWrap, { borderColor: colors.border, backgroundColor: colors.muted }]}>
            <Feather name="search" size={16} color={colors.mutedForeground} />
            <TextInput
              style={[styles.searchInput, { color: colors.foreground }]}
              placeholder="Search by username or name..."
              placeholderTextColor={colors.mutedForeground}
              value={searchQ}
              onChangeText={setSearchQ}
              onSubmitEditing={doSearch}
              returnKeyType="search"
              autoCapitalize="none"
            />
            {searching && <ActivityIndicator color={colors.primary} size="small" />}
          </View>
          <FlatList
            data={searchResults}
            keyExtractor={(u) => String(u.id)}
            scrollEnabled={!!searchResults.length}
            ListEmptyComponent={
              searchQ && !searching ? (
                <View style={styles.center}>
                  <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
                    No results for "{searchQ}"
                  </Text>
                </View>
              ) : null
            }
            contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 0) }]}
            renderItem={({ item: u }) => {
              const alreadyFriend = friendIds.has(u.id);
              const requested = outIds.has(u.id);
              return (
                <View style={[styles.personRow, { borderBottomColor: colors.border }]}>
                  <Avatar uri={u.avatarUrl} name={u.displayName} size={46} />
                  <View style={styles.personInfo}>
                    <Text style={[styles.personName, { color: colors.foreground }]}>{u.displayName}</Text>
                    <Text style={[styles.personSub, { color: colors.mutedForeground }]}>@{u.username}</Text>
                  </View>
                  {alreadyFriend ? (
                    <View style={[styles.tagBadge, { backgroundColor: colors.secondary }]}>
                      <Text style={[styles.tagText, { color: colors.primary }]}>Friends</Text>
                    </View>
                  ) : requested ? (
                    <View style={[styles.tagBadge, { backgroundColor: colors.muted }]}>
                      <Text style={[styles.tagText, { color: colors.mutedForeground }]}>Sent</Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: colors.primary }]}
                      onPress={() => sendMut.mutate(u.id)}
                      disabled={sendMut.isPending}
                    >
                      <Feather name="user-plus" size={16} color="#fff" />
                    </TouchableOpacity>
                  )}
                </View>
              );
            }}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 12,
  },
  backBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 24, fontFamily: "Inter_700Bold" },
  tabBar: {
    flexDirection: "row",
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
  },
  tab: { flex: 1, alignItems: "center", paddingVertical: 12 },
  tabText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 32 },
  emptyText: { fontSize: 15, fontFamily: "Inter_400Regular", textAlign: "center" },
  list: { paddingTop: 4 },
  personRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  personInfo: { flex: 1 },
  personName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  personSub: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  reqBtns: { flexDirection: "row", gap: 8 },
  actionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  tagBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  tagText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginVertical: 12,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 46,
    borderWidth: 1,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, fontFamily: "Inter_400Regular" },
});
