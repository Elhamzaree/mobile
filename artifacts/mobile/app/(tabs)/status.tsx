import { Feather } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import React, { useState } from "react";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar } from "@/components/Avatar";
import { useAuth } from "@/contexts/AuthContext";
import { useApi } from "@/hooks/useApi";
import { useColors } from "@/hooks/useColors";

// API shape from GET /api/statuses — grouped by user
interface StatusItem {
  id: number;
  userId: number;
  type: "text" | "image" | "video";
  mediaUrl: string | null;
  textContent: string | null;
  bgColor: string;
  caption: string | null;
  privacy: string;
  viewCount: number;
  viewed: boolean;
  expiresAt: string;
  createdAt: string;
}

interface StatusGroup {
  user: {
    id: number;
    displayName: string;
    username: string;
    avatarUrl: string | null;
  };
  items: StatusItem[];
  hasUnviewed: boolean;
}

// GET /api/statuses/mine
interface MyStatus extends StatusItem {}

function timeLeft(expiresAt: string) {
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return "Expired";
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
}

export default function StatusScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { apiFetch } = useApi();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [newContent, setNewContent] = useState("");
  const [selectedGroup, setSelectedGroup] = useState<StatusGroup | null>(null);
  const [viewerIndex, setViewerIndex] = useState(0);

  const { data: friendGroups = [], isLoading } = useQuery<StatusGroup[]>({
    queryKey: ["statuses-friends"],
    queryFn: () => apiFetch("/api/statuses"),
    enabled: !!user,
    refetchInterval: 60000,
  });

  const { data: myStatuses = [] } = useQuery<MyStatus[]>({
    queryKey: ["statuses-mine"],
    queryFn: () => apiFetch("/api/statuses/mine"),
    enabled: !!user,
    refetchInterval: 60000,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/statuses", {
        method: "POST",
        body: JSON.stringify({ type: "text", textContent: newContent }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["statuses-mine"] });
      queryClient.invalidateQueries({ queryKey: ["statuses-friends"] });
      setNewContent("");
      setShowCreate(false);
    },
    onError: (e: unknown) => {
      Alert.alert("Error", e instanceof Error ? e.message : "Failed to post status");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/statuses/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["statuses-mine"] });
    },
  });

  const viewMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/statuses/${id}/view`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["statuses-friends"] }),
  });

  function openStoryViewer(group: StatusGroup, idx = 0) {
    setSelectedGroup(group);
    setViewerIndex(idx);
    if (!group.items[idx].viewed) viewMutation.mutate(group.items[idx].id);
  }

  function confirmDelete(id: number) {
    Alert.alert("Delete Status", "Remove this status?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => deleteMutation.mutate(id),
      },
    ]);
  }

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          { paddingTop: topPad + 12, backgroundColor: colors.background },
        ]}
      >
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Status</Text>
        <TouchableOpacity
          style={[styles.iconBtn, { backgroundColor: colors.primary }]}
          onPress={() => setShowCreate(true)}
        >
          <Feather name="plus" size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingBottom:
                insets.bottom + (Platform.OS === "web" ? 34 : 0),
            },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* My Status */}
          <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
            MY STATUS
          </Text>
          <TouchableOpacity
            style={[
              styles.myStatusRow,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
            onPress={() => setShowCreate(true)}
          >
            <View
              style={[
                styles.statusRing,
                {
                  borderColor:
                    myStatuses.length > 0 ? colors.primary : colors.border,
                  borderStyle: myStatuses.length > 0 ? "solid" : "dashed",
                },
              ]}
            >
              <Avatar uri={user?.avatarUrl} name={user?.displayName} size={48} />
            </View>
            <View style={styles.myStatusInfo}>
              <Text style={[styles.myStatusTitle, { color: colors.foreground }]}>
                My Status
              </Text>
              <Text style={[styles.myStatusSub, { color: colors.mutedForeground }]}>
                {myStatuses.length > 0
                  ? `${myStatuses.length} active update${myStatuses.length > 1 ? "s" : ""}`
                  : "Tap to add a status update"}
              </Text>
            </View>
            {myStatuses.length > 0 && (
              <View style={[styles.countBadge, { backgroundColor: colors.primary }]}>
                <Text style={styles.countBadgeText}>{myStatuses.length}</Text>
              </View>
            )}
          </TouchableOpacity>

          {myStatuses.length > 0 && (
            <View style={styles.myStatusList}>
              {myStatuses.map((s) => (
                <View
                  key={s.id}
                  style={[
                    styles.myStatusItem,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text
                    style={[styles.myStatusText, { color: colors.foreground }]}
                    numberOfLines={2}
                  >
                    {s.textContent}
                  </Text>
                  <View style={styles.myStatusMeta}>
                    <Text style={[styles.myStatusTime, { color: colors.primary }]}>
                      {timeLeft(s.expiresAt)}
                    </Text>
                    <View style={styles.viewRow}>
                      <Feather name="eye" size={12} color={colors.mutedForeground} />
                      <Text style={[styles.viewCount, { color: colors.mutedForeground }]}>
                        {s.viewCount}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => confirmDelete(s.id)}>
                      <Feather name="trash-2" size={15} color={colors.destructive} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* Friends' Statuses */}
          {friendGroups.length > 0 && (
            <>
              <Text
                style={[
                  styles.sectionLabel,
                  { color: colors.mutedForeground, marginTop: 16 },
                ]}
              >
                RECENT UPDATES
              </Text>
              {friendGroups.map((group) => (
                <TouchableOpacity
                  key={group.user.id}
                  style={[
                    styles.friendStatusRow,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                  onPress={() => openStoryViewer(group)}
                  activeOpacity={0.7}
                >
                  <View
                    style={[
                      styles.statusRing,
                      {
                        borderColor: group.hasUnviewed
                          ? colors.primary
                          : colors.border,
                        borderWidth: group.hasUnviewed ? 2.5 : 1.5,
                      },
                    ]}
                  >
                    <Avatar
                      uri={group.user.avatarUrl}
                      name={group.user.displayName}
                      size={48}
                    />
                  </View>
                  <View style={styles.friendStatusInfo}>
                    <Text
                      style={[
                        styles.friendName,
                        {
                          color: colors.foreground,
                          fontFamily: group.hasUnviewed
                            ? "Inter_600SemiBold"
                            : "Inter_500Medium",
                        },
                      ]}
                    >
                      {group.user.displayName}
                    </Text>
                    <Text
                      style={[
                        styles.friendPreview,
                        { color: colors.mutedForeground },
                      ]}
                      numberOfLines={1}
                    >
                      {group.items[0].textContent ??
                        (group.items[0].type === "image"
                          ? "📷 Photo"
                          : "🎥 Video")}
                    </Text>
                  </View>
                  <View style={styles.storyMeta}>
                    <Text style={[styles.storyCount, { color: colors.mutedForeground }]}>
                      {group.items.length}
                    </Text>
                    <Text style={[styles.storyTime, { color: colors.mutedForeground }]}>
                      {timeLeft(group.items[0].expiresAt)}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </>
          )}

          {friendGroups.length === 0 && myStatuses.length === 0 && !isLoading && (
            <View style={styles.center}>
              <Feather name="circle" size={48} color={colors.border} />
              <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
                No status updates yet
              </Text>
            </View>
          )}
        </ScrollView>
      )}

      {/* Story Viewer Modal */}
      {selectedGroup && (
        <Modal visible animationType="fade" onRequestClose={() => setSelectedGroup(null)}>
          <View style={[styles.viewer, { backgroundColor: "#000" }]}>
            <View style={styles.viewerProgress}>
              {selectedGroup.items.map((_, i) => (
                <View
                  key={i}
                  style={[
                    styles.progressBar,
                    { backgroundColor: i <= viewerIndex ? "#fff" : "rgba(255,255,255,0.3)" },
                  ]}
                />
              ))}
            </View>
            <View style={styles.viewerHeader}>
              <Avatar
                uri={selectedGroup.user.avatarUrl}
                name={selectedGroup.user.displayName}
                size={36}
              />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={{ color: "#fff", fontFamily: "Inter_600SemiBold", fontSize: 15 }}>
                  {selectedGroup.user.displayName}
                </Text>
                <Text style={{ color: "rgba(255,255,255,0.7)", fontSize: 12, fontFamily: "Inter_400Regular" }}>
                  {timeLeft(selectedGroup.items[viewerIndex].expiresAt)}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedGroup(null)}>
                <Feather name="x" size={24} color="#fff" />
              </TouchableOpacity>
            </View>

            <View style={styles.viewerContent}>
              <View
                style={[
                  styles.textCard,
                  { backgroundColor: selectedGroup.items[viewerIndex].bgColor || "#6366f1" },
                ]}
              >
                <Text style={styles.viewerText}>
                  {selectedGroup.items[viewerIndex].textContent}
                </Text>
              </View>
            </View>

            <View style={styles.viewerNav}>
              <TouchableOpacity
                style={styles.navHalf}
                onPress={() => {
                  const prev = viewerIndex - 1;
                  if (prev >= 0) {
                    setViewerIndex(prev);
                    if (!selectedGroup.items[prev].viewed) {
                      viewMutation.mutate(selectedGroup.items[prev].id);
                    }
                  } else {
                    setSelectedGroup(null);
                  }
                }}
              />
              <TouchableOpacity
                style={styles.navHalf}
                onPress={() => {
                  const next = viewerIndex + 1;
                  if (next < selectedGroup.items.length) {
                    setViewerIndex(next);
                    if (!selectedGroup.items[next].viewed) {
                      viewMutation.mutate(selectedGroup.items[next].id);
                    }
                  } else {
                    setSelectedGroup(null);
                  }
                }}
              />
            </View>
          </View>
        </Modal>
      )}

      {/* Create Status Modal */}
      <Modal visible={showCreate} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>New Status</Text>
            <TextInput
              style={[
                styles.statusInput,
                {
                  color: colors.foreground,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                },
              ]}
              placeholder="What's on your mind? (visible 24h)"
              placeholderTextColor={colors.mutedForeground}
              value={newContent}
              onChangeText={setNewContent}
              multiline
              maxLength={500}
              autoFocus
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.muted }]}
                onPress={() => {
                  setShowCreate(false);
                  setNewContent("");
                }}
              >
                <Text style={[styles.modalBtnText, { color: colors.foreground }]}>
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalBtn,
                  {
                    backgroundColor: colors.primary,
                    opacity:
                      !newContent.trim() || createMutation.isPending ? 0.6 : 1,
                  },
                ]}
                onPress={() => createMutation.mutate()}
                disabled={!newContent.trim() || createMutation.isPending}
              >
                {createMutation.isPending ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={[styles.modalBtnText, { color: "#fff" }]}>Post</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 40,
  },
  scrollContent: { paddingHorizontal: 16, paddingTop: 4, gap: 8 },
  sectionLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1,
    marginBottom: 4,
    marginLeft: 2,
  },
  myStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  myStatusInfo: { flex: 1 },
  myStatusTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  myStatusSub: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  myStatusList: { gap: 8 },
  myStatusItem: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
  },
  myStatusText: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 20 },
  myStatusMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  myStatusTime: { fontSize: 12, fontFamily: "Inter_500Medium", flex: 1 },
  viewRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  viewCount: { fontSize: 12, fontFamily: "Inter_400Regular" },
  countBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  countBadgeText: { color: "#fff", fontSize: 12, fontFamily: "Inter_700Bold" },
  statusRing: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
  },
  friendStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  friendStatusInfo: { flex: 1, gap: 2 },
  friendName: { fontSize: 15 },
  friendPreview: { fontSize: 13, fontFamily: "Inter_400Regular" },
  storyMeta: { alignItems: "flex-end", gap: 4 },
  storyCount: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  storyTime: { fontSize: 11, fontFamily: "Inter_400Regular" },
  emptyText: { fontSize: 15, fontFamily: "Inter_400Regular" },
  // Story Viewer
  viewer: { flex: 1 },
  viewerProgress: {
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 16,
    paddingTop: 56,
    paddingBottom: 8,
  },
  progressBar: { flex: 1, height: 3, borderRadius: 2 },
  viewerHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  viewerContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  textCard: {
    width: "100%",
    borderRadius: 20,
    padding: 32,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 200,
  },
  viewerText: {
    fontSize: 22,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
    textAlign: "center",
    lineHeight: 32,
  },
  viewerNav: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
  },
  navHalf: { flex: 1 },
  // Create modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  modalCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    gap: 16,
    marginHorizontal: 12,
    marginBottom: 32,
  },
  modalTitle: { fontSize: 20, fontFamily: "Inter_700Bold" },
  statusInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    minHeight: 100,
    textAlignVertical: "top",
  },
  modalBtns: { flexDirection: "row", gap: 12 },
  modalBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
