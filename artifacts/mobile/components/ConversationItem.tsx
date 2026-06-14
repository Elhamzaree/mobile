import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Avatar } from "./Avatar";
import { useColors } from "@/hooks/useColors";

export interface ConversationSummary {
  friendId: number;
  friend: {
    id: number;
    displayName: string;
    username: string;
    avatarUrl: string | null;
    isOnline: boolean;
  };
  lastMessage: {
    content: string;
    createdAt: string;
    senderId: number;
  } | null;
  unreadCount: number;
}

interface Props {
  conversation: ConversationSummary;
  onPress: () => void;
  currentUserId: number;
}

function timeAgo(dateStr: string) {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (hours < 24) return `${hours}h`;
  if (days < 7) return `${days}d`;
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function ConversationItem({ conversation, onPress, currentUserId }: Props) {
  const colors = useColors();
  const { friend, lastMessage, unreadCount } = conversation;
  const hasUnread = unreadCount > 0;

  const preview = lastMessage
    ? lastMessage.senderId === currentUserId
      ? `You: ${lastMessage.content}`
      : lastMessage.content
    : "No messages yet";

  return (
    <TouchableOpacity
      style={[styles.container, { borderBottomColor: colors.border }]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Avatar
        uri={friend.avatarUrl}
        name={friend.displayName}
        size={52}
        online={friend.isOnline}
      />
      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text
            style={[
              styles.name,
              {
                color: colors.foreground,
                fontFamily: hasUnread
                  ? "Inter_600SemiBold"
                  : "Inter_500Medium",
              },
            ]}
            numberOfLines={1}
          >
            {friend.displayName}
          </Text>
          {lastMessage && (
            <Text
              style={[
                styles.time,
                {
                  color: hasUnread ? colors.primary : colors.mutedForeground,
                  fontFamily: hasUnread
                    ? "Inter_600SemiBold"
                    : "Inter_400Regular",
                },
              ]}
            >
              {timeAgo(lastMessage.createdAt)}
            </Text>
          )}
        </View>
        <View style={styles.bottomRow}>
          <Text
            style={[
              styles.preview,
              {
                color: hasUnread ? colors.foreground : colors.mutedForeground,
                fontFamily: hasUnread
                  ? "Inter_500Medium"
                  : "Inter_400Regular",
                flex: 1,
              },
            ]}
            numberOfLines={1}
          >
            {preview}
          </Text>
          {hasUnread && (
            <View style={[styles.badge, { backgroundColor: colors.primary }]}>
              <Text style={[styles.badgeText, { color: colors.primaryForeground }]}>
                {unreadCount > 99 ? "99+" : unreadCount}
              </Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  content: {
    flex: 1,
    gap: 4,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  name: {
    fontSize: 16,
    flex: 1,
  },
  time: {
    fontSize: 12,
  },
  preview: {
    fontSize: 14,
  },
  badge: {
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  badgeText: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
  },
});
