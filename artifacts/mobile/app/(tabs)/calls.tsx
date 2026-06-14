import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import React from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar } from "@/components/Avatar";
import { useAuth } from "@/contexts/AuthContext";
import { useApi } from "@/hooks/useApi";
import { useColors } from "@/hooks/useColors";

// API response shape from GET /api/calls
interface CallRecord {
  id: number;
  callId: string;
  callerId: number;
  receiverId: number;
  type: "audio" | "video";
  status: "missed" | "completed" | "rejected" | "ongoing";
  duration: number | null;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  // flat fields from SQL join
  callerName: string;
  callerAvatar: string | null;
  receiverName: string;
  receiverAvatar: string | null;
}

function formatDuration(seconds: number | null) {
  if (!seconds) return "";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function relativeTime(dateStr: string) {
  const date = new Date(dateStr);
  const diff = Date.now() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days === 1) return "Yesterday";
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

const STATUS_COLOR: Record<string, string> = {
  completed: "#22c55e",
  missed: "#ef4444",
  rejected: "#f97316",
  ongoing: "#6366f1",
};

export default function CallsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { apiFetch } = useApi();

  const { data: calls = [], isLoading } = useQuery<CallRecord[]>({
    queryKey: ["calls"],
    queryFn: () => apiFetch("/api/calls"),
    enabled: !!user,
  });

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          { paddingTop: topPad + 12, backgroundColor: colors.background },
        ]}
      >
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Calls</Text>
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : calls.length === 0 ? (
        <View style={styles.center}>
          <Feather name="phone" size={52} color={colors.border} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No calls yet</Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            Start a call from a chat conversation
          </Text>
        </View>
      ) : (
        <FlatList
          data={calls}
          keyExtractor={(item) => item.callId}
          scrollEnabled={!!calls.length}
          contentContainerStyle={[
            styles.list,
            {
              paddingBottom:
                insets.bottom + (Platform.OS === "web" ? 34 : 0),
            },
          ]}
          renderItem={({ item }) => {
            const isIncoming = item.receiverId === user?.id;
            const otherName = isIncoming ? item.callerName : item.receiverName;
            const otherAvatar = isIncoming
              ? item.callerAvatar
              : item.receiverAvatar;
            const isMissed =
              item.status === "missed" && isIncoming;

            return (
              <View
                style={[
                  styles.callCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Avatar uri={otherAvatar} name={otherName} size={48} />
                <View style={styles.callInfo}>
                  <Text style={[styles.callName, { color: colors.foreground }]}>
                    {otherName}
                  </Text>
                  <View style={styles.callMeta}>
                    <Feather
                      name={
                        isIncoming
                          ? "phone-incoming"
                          : "phone-outgoing"
                      }
                      size={13}
                      color={
                        isMissed ? "#ef4444" : colors.mutedForeground
                      }
                    />
                    <Text
                      style={[
                        styles.callStatus,
                        {
                          color: isMissed
                            ? "#ef4444"
                            : colors.mutedForeground,
                        },
                      ]}
                    >
                      {item.status.charAt(0).toUpperCase() +
                        item.status.slice(1)}
                      {item.duration
                        ? ` · ${formatDuration(item.duration)}`
                        : ""}
                    </Text>
                  </View>
                </View>
                <View style={styles.callRight}>
                  <Feather
                    name={
                      item.type === "video" ? "video" : "phone"
                    }
                    size={18}
                    color={
                      STATUS_COLOR[item.status] || colors.primary
                    }
                  />
                  <Text
                    style={[
                      styles.callTime,
                      { color: colors.mutedForeground },
                    ]}
                  >
                    {relativeTime(item.createdAt)}
                  </Text>
                </View>
              </View>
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
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  headerTitle: { fontSize: 28, fontFamily: "Inter_700Bold" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  list: { paddingHorizontal: 16, paddingTop: 8, gap: 10 },
  callCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  callInfo: { flex: 1, gap: 4 },
  callName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  callMeta: { flexDirection: "row", alignItems: "center", gap: 6 },
  callStatus: { fontSize: 13, fontFamily: "Inter_400Regular" },
  callRight: { alignItems: "flex-end", gap: 6 },
  callTime: { fontSize: 12, fontFamily: "Inter_400Regular" },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_600SemiBold" },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    paddingHorizontal: 32,
  },
});
