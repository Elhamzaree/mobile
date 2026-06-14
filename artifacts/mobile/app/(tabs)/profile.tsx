import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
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

export default function ProfileScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, logout, updateUser } = useAuth();
  const { apiFetch } = useApi();

  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [statusText, setStatusText] = useState(user?.statusText ?? "");
  const [saving, setSaving] = useState(false);

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  async function handleSave() {
    setSaving(true);
    try {
      const updated = await apiFetch<typeof user>("/api/auth/me/profile", {
        method: "PATCH",
        body: JSON.stringify({ displayName, statusText }),
      });
      if (updated) updateUser(updated as any);
      setEditing(false);
    } catch (e: unknown) {
      Alert.alert("Error", e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  function handleLogout() {
    Alert.alert("Sign Out", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          await logout();
          router.replace("/(auth)/login");
        },
      },
    ]);
  }

  if (!user) return null;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: topPad + 12,
            paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 24),
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <LinearGradient
          colors={["#6366f1", "#8b5cf6"]}
          style={styles.heroGradient}
        >
          <View style={styles.avatarRow}>
            <Avatar uri={user.avatarUrl} name={user.displayName} size={88} />
            <View style={styles.heroText}>
              <Text style={styles.heroName}>{user.displayName}</Text>
              <Text style={styles.heroUsername}>@{user.username}</Text>
              {user.statusText && (
                <Text style={styles.heroStatus}>{user.statusText}</Text>
              )}
            </View>
          </View>
        </LinearGradient>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>ACCOUNT INFO</Text>

          <View style={[styles.infoRow, { borderBottomColor: colors.border }]}>
            <Feather name="mail" size={16} color={colors.mutedForeground} />
            <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>Email</Text>
            <Text style={[styles.infoValue, { color: colors.foreground }]}>{user.email}</Text>
          </View>

          <View style={[styles.infoRow, { borderBottomColor: colors.border }]}>
            <Feather name="at-sign" size={16} color={colors.mutedForeground} />
            <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>Username</Text>
            <Text style={[styles.infoValue, { color: colors.foreground }]}>@{user.username}</Text>
          </View>

          <View style={[styles.infoRow, { borderBottomColor: "transparent" }]}>
            <Feather name="shield" size={16} color={colors.mutedForeground} />
            <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>Role</Text>
            <Text style={[styles.infoValue, { color: colors.foreground }]}>{user.role}</Text>
          </View>
        </View>

        {editing ? (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>EDIT PROFILE</Text>

            <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Display Name</Text>
            <TextInput
              style={[styles.input, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background }]}
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Display Name"
              placeholderTextColor={colors.mutedForeground}
            />

            <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>Status</Text>
            <TextInput
              style={[styles.input, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background }]}
              value={statusText}
              onChangeText={setStatusText}
              placeholder="What's your status?"
              placeholderTextColor={colors.mutedForeground}
              maxLength={100}
            />

            <View style={styles.editBtns}>
              <TouchableOpacity
                style={[styles.editBtn, { backgroundColor: colors.muted }]}
                onPress={() => setEditing(false)}
              >
                <Text style={[styles.editBtnText, { color: colors.foreground }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.editBtn, { backgroundColor: colors.primary }]}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={[styles.editBtnText, { color: "#fff" }]}>Save</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.actionRow, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => { setDisplayName(user.displayName); setStatusText(user.statusText ?? ""); setEditing(true); }}
          >
            <Feather name="edit-2" size={18} color={colors.primary} />
            <Text style={[styles.actionText, { color: colors.foreground }]}>Edit Profile</Text>
            <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[styles.actionRow, { backgroundColor: colors.card, borderColor: colors.border }]}
          onPress={() => router.push("/friends")}
        >
          <Feather name="users" size={18} color={colors.primary} />
          <Text style={[styles.actionText, { color: colors.foreground }]}>Friends & Requests</Text>
          <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionRow, { backgroundColor: "#ef444415", borderColor: "#ef444430" }]}
          onPress={handleLogout}
        >
          <Feather name="log-out" size={18} color="#ef4444" />
          <Text style={[styles.actionText, { color: "#ef4444" }]}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { gap: 16, paddingHorizontal: 16 },
  heroGradient: {
    borderRadius: 20,
    padding: 24,
  },
  avatarRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  heroText: { flex: 1, gap: 4 },
  heroName: { fontSize: 22, fontFamily: "Inter_700Bold", color: "#fff" },
  heroUsername: { fontSize: 14, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.7)" },
  heroStatus: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.8)", marginTop: 2 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  infoLabel: { fontSize: 14, fontFamily: "Inter_400Regular", width: 80 },
  infoValue: { fontSize: 14, fontFamily: "Inter_500Medium", flex: 1, textAlign: "right" },
  fieldLabel: { fontSize: 12, fontFamily: "Inter_500Medium", marginBottom: -4 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
  },
  editBtns: { flexDirection: "row", gap: 10, marginTop: 4 },
  editBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  editBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  actionText: { flex: 1, fontSize: 15, fontFamily: "Inter_500Medium" },
});
