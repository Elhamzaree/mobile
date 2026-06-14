import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/contexts/AuthContext";
import { useColors } from "@/hooks/useColors";
import { clearAllData, getSetting, setSetting } from "@/lib/localDb";

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const { user, logout } = useAuth();

  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [readReceiptsEnabled, setReadReceiptsEnabled] = useState(true);

  useEffect(() => {
    setNotificationsEnabled(getSetting("notifications_enabled") !== "false");
    setSoundEnabled(getSetting("sound_enabled") !== "false");
    setReadReceiptsEnabled(getSetting("read_receipts_enabled") !== "false");
  }, []);

  function toggleSetting(
    key: string,
    value: boolean,
    setter: (v: boolean) => void
  ) {
    setter(value);
    setSetting(key, value ? "true" : "false");
  }

  function handleClearCache() {
    Alert.alert(
      "Clear Local Cache",
      "This will remove all locally stored messages and conversations from this device. Your data is still saved on the server.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: () => {
            clearAllData();
            Alert.alert("Done", "Local cache cleared.");
          },
        },
      ]
    );
  }

  function handleLogout() {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          clearAllData();
          await logout();
          router.replace("/(auth)/login");
        },
      },
    ]);
  }

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 12, backgroundColor: colors.background }]}>
        <Text style={[styles.headerTitle, { color: colors.foreground }]}>Settings</Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 24) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {user && (
          <View style={[styles.accountCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
              <Text style={styles.avatarInitials}>
                {user.displayName
                  .split(" ")
                  .map((w) => w[0])
                  .join("")
                  .toUpperCase()
                  .slice(0, 2)}
              </Text>
            </View>
            <View style={styles.accountInfo}>
              <Text style={[styles.accountName, { color: colors.foreground }]}>
                {user.displayName}
              </Text>
              <Text style={[styles.accountEmail, { color: colors.mutedForeground }]}>
                {user.email}
              </Text>
            </View>
            <TouchableOpacity onPress={() => router.push("/(tabs)/profile")}>
              <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>
        )}

        <SettingSection title="NOTIFICATIONS">
          <SettingRow
            icon="bell"
            label="Push Notifications"
            colors={colors}
            rightEl={
              <Switch
                value={notificationsEnabled}
                onValueChange={(v) =>
                  toggleSetting("notifications_enabled", v, setNotificationsEnabled)
                }
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#fff"
              />
            }
          />
          <SettingRow
            icon="volume-2"
            label="Message Sounds"
            colors={colors}
            isLast
            rightEl={
              <Switch
                value={soundEnabled}
                onValueChange={(v) =>
                  toggleSetting("sound_enabled", v, setSoundEnabled)
                }
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#fff"
              />
            }
          />
        </SettingSection>

        <SettingSection title="PRIVACY">
          <SettingRow
            icon="check-circle"
            label="Read Receipts"
            colors={colors}
            isLast
            rightEl={
              <Switch
                value={readReceiptsEnabled}
                onValueChange={(v) =>
                  toggleSetting("read_receipts_enabled", v, setReadReceiptsEnabled)
                }
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#fff"
              />
            }
          />
        </SettingSection>

        <SettingSection title="STORAGE">
          <SettingRow
            icon="database"
            label="Clear Local Cache"
            colors={colors}
            isLast
            onPress={handleClearCache}
            destructive
            rightEl={<Feather name="chevron-right" size={18} color={colors.destructive} />}
          />
        </SettingSection>

        <SettingSection title="ACCOUNT">
          <SettingRow
            icon="user"
            label="Edit Profile"
            colors={colors}
            onPress={() => router.push("/(tabs)/profile")}
            rightEl={<Feather name="chevron-right" size={18} color={colors.mutedForeground} />}
          />
          <SettingRow
            icon="users"
            label="Friends & Requests"
            colors={colors}
            onPress={() => router.push("/friends")}
            rightEl={<Feather name="chevron-right" size={18} color={colors.mutedForeground} />}
          />
          <SettingRow
            icon="log-out"
            label="Sign Out"
            colors={colors}
            onPress={handleLogout}
            destructive
            isLast
            rightEl={<Feather name="chevron-right" size={18} color={colors.destructive} />}
          />
        </SettingSection>

        <Text style={[styles.version, { color: colors.mutedForeground }]}>
          ElhamChat Mobile v1.0.0
        </Text>
      </ScrollView>
    </View>
  );
}

interface SettingSectionProps {
  title: string;
  children: React.ReactNode;
}

function SettingSection({ title, children }: SettingSectionProps) {
  return (
    <View style={styles.section}>
      <Text style={{ fontSize: 11, fontFamily: "Inter_600SemiBold", color: "#6b7280", marginBottom: 6, letterSpacing: 1, marginLeft: 4 }}>
        {title}
      </Text>
      <View style={{ borderRadius: 16, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: "#e5e7eb" }}>
        {children}
      </View>
    </View>
  );
}

interface SettingRowProps {
  icon: string;
  label: string;
  colors: ReturnType<typeof useColors>;
  rightEl?: React.ReactNode;
  onPress?: () => void;
  isLast?: boolean;
  destructive?: boolean;
}

function SettingRow({ icon, label, colors, rightEl, onPress, isLast, destructive }: SettingRowProps) {
  const textColor = destructive ? colors.destructive : colors.foreground;
  const iconColor = destructive ? colors.destructive : colors.primary;

  return (
    <TouchableOpacity
      style={[
        styles.settingRow,
        { backgroundColor: colors.card, borderBottomColor: colors.border },
        isLast && { borderBottomWidth: 0 },
      ]}
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={onPress ? 0.7 : 1}
    >
      <View style={[styles.iconWrap, { backgroundColor: iconColor + "20" }]}>
        <Feather name={icon as any} size={16} color={iconColor} />
      </View>
      <Text style={[styles.settingLabel, { color: textColor }]}>{label}</Text>
      {rightEl}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  headerTitle: { fontSize: 28, fontFamily: "Inter_700Bold" },
  content: { paddingHorizontal: 16, gap: 8, paddingTop: 8 },
  accountCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    gap: 14,
    marginBottom: 8,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    color: "#fff",
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
  },
  accountInfo: { flex: 1 },
  accountName: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  accountEmail: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  section: { gap: 6, marginBottom: 8 },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 14,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  settingLabel: { flex: 1, fontSize: 15, fontFamily: "Inter_500Medium" },
  version: {
    textAlign: "center",
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 8,
    paddingBottom: 8,
  },
});
