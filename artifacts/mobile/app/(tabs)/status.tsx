import { Feather } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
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

interface Status {
  id: number;
  userId: number;
  content: string;
  mediaUrl: string | null;
  viewCount: number;
  expiresAt: string;
  createdAt: string;
  user: {
    id: number;
    displayName: string;
    username: string;
    avatarUrl: string | null;
  };
}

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

  const { data: statuses = [], isLoading } = useQuery<Status[]>({
    queryKey: ["statuses"],
    queryFn: () => apiFetch("/api/statuses"),
    enabled: !!user,
    refetchInterval: 60000,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/statuses", {
        method: "POST",
        body: JSON.stringify({ content: newContent }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["statuses"] });
      setNewContent("");
      setShowCreate(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/statuses/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["statuses"] });
    },
  });

  const myStatuses = statuses.filter((s) => s.userId === user?.id);
  const friendStatuses = statuses.filter((s) => s.userId !== user?.id);

  const topPad = Platform.OS === "web" ? 67 : insets.top;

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

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 12, backgroundColor: colors.background }]}>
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
        <FlatList
          data={[...myStatuses, ...friendStatuses]}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 0) },
          ]}
          scrollEnabled={!!(myStatuses.length + friendStatuses.length)}
          ListHeaderComponent={
            myStatuses.length === 0 ? (
              <TouchableOpacity
                style={[styles.myStatusAdd, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={() => setShowCreate(true)}
              >
                <View style={[styles.addCircle, { backgroundColor: colors.primary }]}>
                  <Feather name="plus" size={24} color="#fff" />
                </View>
                <View>
                  <Text style={[styles.myStatusLabel, { color: colors.foreground }]}>
                    My Status
                  </Text>
                  <Text style={[styles.myStatusSub, { color: colors.mutedForeground }]}>
                    Tap to add a status
                  </Text>
                </View>
              </TouchableOpacity>
            ) : null
          }
          ListEmptyComponent={
            myStatuses.length === 0 ? (
              <View style={styles.center}>
                <Feather name="circle" size={48} color={colors.border} />
                <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
                  No status updates yet
                </Text>
              </View>
            ) : null
          }
          renderItem={({ item }) => (
            <View
              style={[styles.statusCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <View style={[styles.statusRing, { borderColor: colors.primary }]}>
                <Avatar uri={item.user.avatarUrl} name={item.user.displayName} size={46} />
              </View>
              <View style={styles.statusContent}>
                <Text style={[styles.statusName, { color: colors.foreground }]}>
                  {item.userId === user?.id ? "My Status" : item.user.displayName}
                </Text>
                <Text style={[styles.statusText, { color: colors.mutedForeground }]} numberOfLines={2}>
                  {item.content}
                </Text>
                <Text style={[styles.statusTime, { color: colors.primary }]}>
                  {timeLeft(item.expiresAt)}
                </Text>
              </View>
              {item.userId === user?.id && (
                <TouchableOpacity onPress={() => confirmDelete(item.id)}>
                  <Feather name="trash-2" size={18} color={colors.destructive} />
                </TouchableOpacity>
              )}
              {item.userId !== user?.id && (
                <View style={[styles.viewBadge, { backgroundColor: colors.secondary }]}>
                  <Feather name="eye" size={13} color={colors.mutedForeground} />
                  <Text style={[styles.viewCount, { color: colors.mutedForeground }]}>
                    {item.viewCount}
                  </Text>
                </View>
              )}
            </View>
          )}
        />
      )}

      <Modal visible={showCreate} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>New Status</Text>
            <TextInput
              style={[styles.statusInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background }]}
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
                onPress={() => { setShowCreate(false); setNewContent(""); }}
              >
                <Text style={[styles.modalBtnText, { color: colors.foreground }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.primary, opacity: !newContent.trim() || createMutation.isPending ? 0.6 : 1 }]}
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
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  list: { paddingHorizontal: 16, paddingTop: 8, gap: 10 },
  myStatusAdd: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 10,
  },
  addCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  myStatusLabel: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  myStatusSub: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  statusCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  statusRing: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
  statusContent: { flex: 1, gap: 2 },
  statusName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  statusText: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 18 },
  statusTime: { fontSize: 11, fontFamily: "Inter_500Medium", marginTop: 2 },
  viewBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  viewCount: { fontSize: 12, fontFamily: "Inter_500Medium" },
  emptyText: { fontSize: 15, fontFamily: "Inter_400Regular" },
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
