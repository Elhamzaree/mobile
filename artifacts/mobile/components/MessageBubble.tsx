import { Feather } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useColors } from "@/hooks/useColors";

export interface Message {
  id: number;
  senderId: number;
  content: string;
  createdAt: string;
  isEdited?: boolean;
  isDeleted?: boolean;
  status?: "sent" | "delivered" | "read";
}

interface Props {
  message: Message;
  isMine: boolean;
}

export function MessageBubble({ message, isMine }: Props) {
  const colors = useColors();

  const time = new Date(message.createdAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <View style={[styles.row, isMine ? styles.rowMine : styles.rowTheirs]}>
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
        {message.isDeleted ? (
          <Text
            style={[
              styles.deleted,
              {
                color: isMine
                  ? "rgba(255,255,255,0.5)"
                  : colors.mutedForeground,
              },
            ]}
          >
            🚫 Message deleted
          </Text>
        ) : (
          <Text
            style={[
              styles.content,
              {
                color: isMine
                  ? colors.bubbleForeground
                  : colors.bubbleReceivedForeground,
              },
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
                {
                  color: isMine
                    ? "rgba(255,255,255,0.6)"
                    : colors.mutedForeground,
                },
              ]}
            >
              edited
            </Text>
          )}
          <Text
            style={[
              styles.time,
              {
                color: isMine
                  ? "rgba(255,255,255,0.7)"
                  : colors.mutedForeground,
              },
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
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: 12,
    paddingVertical: 2,
    flexDirection: "row",
  },
  rowMine: {
    justifyContent: "flex-end",
  },
  rowTheirs: {
    justifyContent: "flex-start",
  },
  bubble: {
    maxWidth: "78%",
    paddingHorizontal: 14,
    paddingVertical: 9,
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
  time: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  edited: {
    fontSize: 10,
    fontFamily: "Inter_400Regular",
    fontStyle: "italic",
  },
});
