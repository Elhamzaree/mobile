import { Feather } from "@expo/vector-icons";
import React from "react";
import {
  ActionSheetIOS,
  Alert,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useColors } from "@/hooks/useColors";

export interface Message {
  id: number;
  senderId: number;
  content: string;
  createdAt: string;
  isEdited?: boolean;
  isDeleted?: boolean;
  messageType?: string;
  status?: "sent" | "delivered" | "read";
  replyToMessage?: { id: number; senderId: number; content: string; messageType?: string; fileName?: string | null } | null;
}

interface Props {
  message: Message;
  isMine: boolean;
  onEdit?: (message: Message) => void;
  onDelete?: (message: Message) => void;
  onReply?: (message: Message) => void;
}

export function MessageBubble({ message, isMine, onEdit, onDelete, onReply }: Props) {
  const colors = useColors();

  const time = new Date(message.createdAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  function handleLongPress() {
    if (message.isDeleted) return;
    const actions: string[] = [];
    if (onReply) actions.push("Reply");
    if (isMine && message.messageType === "text" && onEdit) actions.push("Edit");
    if (isMine && onDelete) actions.push("Delete");
    if (actions.length === 0) return;

    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ["Cancel", ...actions],
          cancelButtonIndex: 0,
          destructiveButtonIndex: actions.indexOf("Delete") >= 0 ? actions.indexOf("Delete") + 1 : undefined,
        },
        (buttonIndex) => {
          if (buttonIndex === 0) return;
          const action = actions[buttonIndex - 1];
          if (action === "Reply") onReply?.(message);
          if (action === "Edit") onEdit?.(message);
          if (action === "Delete") confirmDelete();
        }
      );
    } else {
      Alert.alert(
        "Message",
        undefined,
        [
          ...(onReply ? [{ text: "Reply", onPress: () => onReply(message) }] : []),
          ...(isMine && message.messageType === "text" && onEdit
            ? [{ text: "Edit", onPress: () => onEdit(message) }]
            : []),
          ...(isMine && onDelete
            ? [{ text: "Delete", style: "destructive" as const, onPress: confirmDelete }]
            : []),
          { text: "Cancel", style: "cancel" as const },
        ]
      );
    }
  }

  function confirmDelete() {
    Alert.alert(
      "Delete message?",
      "This will delete the message for everyone.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => onDelete?.(message) },
      ]
    );
  }

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onLongPress={handleLongPress}
      delayLongPress={350}
      style={[styles.row, isMine ? styles.rowMine : styles.rowTheirs]}
    >
      <View
        style={[
          styles.bubble,
          {
            backgroundColor: isMine ? colors.bubble : colors.bubbleReceived,
            borderRadius: 18,
            borderBottomRightRadius: isMine ? 4 : 18,
            borderBottomLeftRadius: isMine ? 18 : 4,
          },
        ]}
      >
        {/* Reply preview */}
        {message.replyToMessage && !message.isDeleted && (
          <View style={[styles.replyBar, { borderLeftColor: isMine ? "rgba(255,255,255,0.5)" : colors.primary }]}>
            <Text style={[styles.replyText, { color: isMine ? "rgba(255,255,255,0.75)" : colors.mutedForeground }]} numberOfLines={1}>
              {message.replyToMessage.content || message.replyToMessage.fileName || "Attachment"}
            </Text>
          </View>
        )}

        {message.isDeleted ? (
          <Text
            style={[
              styles.deleted,
              { color: isMine ? "rgba(255,255,255,0.5)" : colors.mutedForeground },
            ]}
          >
            🚫 Message deleted
          </Text>
        ) : (
          <Text
            style={[
              styles.content,
              { color: isMine ? colors.bubbleForeground : colors.bubbleReceivedForeground },
            ]}
          >
            {message.content}
          </Text>
        )}
        <View style={styles.meta}>
          {message.isEdited && !message.isDeleted && (
            <Text
              style={[
                styles.edited,
                { color: isMine ? "rgba(255,255,255,0.6)" : colors.mutedForeground },
              ]}
            >
              edited
            </Text>
          )}
          <Text
            style={[
              styles.time,
              { color: isMine ? "rgba(255,255,255,0.7)" : colors.mutedForeground },
            ]}
          >
            {time}
          </Text>
          {isMine && (
            <Feather
              name={
                message.status === "read"
                  ? "check-circle"
                  : message.status === "delivered"
                    ? "check"
                    : "clock"
              }
              size={11}
              color={
                message.status === "read"
                  ? "#22c55e"
                  : "rgba(255,255,255,0.7)"
              }
              style={{ marginLeft: 3 }}
            />
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: 12,
    paddingVertical: 2,
    flexDirection: "row",
  },
  rowMine: { justifyContent: "flex-end" },
  rowTheirs: { justifyContent: "flex-start" },
  bubble: {
    maxWidth: "78%",
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  replyBar: {
    borderLeftWidth: 3,
    paddingLeft: 8,
    marginBottom: 6,
  },
  replyText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    fontStyle: "italic",
  },
  content: {
    fontSize: 15,
    lineHeight: 21,
    fontFamily: "Inter_400Regular",
  },
  deleted: {
    fontSize: 14,
    fontStyle: "italic",
    fontFamily: "Inter_400Regular",
  },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: 4,
    gap: 3,
  },
  time: { fontSize: 11, fontFamily: "Inter_400Regular" },
  edited: { fontSize: 10, fontFamily: "Inter_400Regular", fontStyle: "italic" },
});
