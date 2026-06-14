import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/contexts/AuthContext";
import { useColors } from "@/hooks/useColors";

export default function RegisterScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { register } = useAuth();

  const [form, setForm] = useState({
    email: "",
    password: "",
    username: "",
    displayName: "",
  });
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set(key: keyof typeof form) {
    return (value: string) => setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleRegister() {
    if (!form.email || !form.password || !form.username || !form.displayName) {
      setError("All fields are required");
      return;
    }
    if (form.password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await register(form);
      router.replace("/(tabs)/chats");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <LinearGradient
      colors={["#0f0f1a", "#1a1040", "#0f0f1a"]}
      style={[styles.gradient, { paddingTop: insets.top }]}
    >
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
      >
        <TouchableOpacity
          style={[styles.backBtn, { marginTop: 8 }]}
          onPress={() => router.back()}
        >
          <Feather name="arrow-left" size={24} color="#fff" />
        </TouchableOpacity>

        <View style={styles.header}>
          <LinearGradient colors={["#6366f1", "#8b5cf6"]} style={styles.iconContainer}>
            <Feather name="message-circle" size={32} color="#fff" />
          </LinearGradient>
          <Text style={styles.appName}>Create Account</Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {error && (
            <View style={[styles.errorBox, { backgroundColor: "#ef444422", borderColor: "#ef4444" }]}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {[
            { key: "displayName" as const, label: "Display Name", icon: "user", keyboard: "default" as const },
            { key: "username" as const, label: "Username", icon: "at-sign", keyboard: "default" as const },
            { key: "email" as const, label: "Email", icon: "mail", keyboard: "email-address" as const },
          ].map(({ key, label, icon, keyboard }) => (
            <View key={key} style={[styles.inputWrap, { borderColor: colors.border, backgroundColor: colors.background }]}>
              <Feather name={icon as any} size={18} color={colors.mutedForeground} />
              <TextInput
                style={[styles.input, { color: colors.foreground }]}
                placeholder={label}
                placeholderTextColor={colors.mutedForeground}
                value={form[key]}
                onChangeText={set(key)}
                keyboardType={keyboard}
                autoCapitalize={key === "email" ? "none" : key === "username" ? "none" : "words"}
                autoCorrect={false}
              />
            </View>
          ))}

          <View style={[styles.inputWrap, { borderColor: colors.border, backgroundColor: colors.background }]}>
            <Feather name="lock" size={18} color={colors.mutedForeground} />
            <TextInput
              style={[styles.input, { color: colors.foreground }]}
              placeholder="Password (min 8 chars)"
              placeholderTextColor={colors.mutedForeground}
              value={form.password}
              onChangeText={set("password")}
              secureTextEntry={!showPw}
              autoCapitalize="none"
            />
            <TouchableOpacity onPress={() => setShowPw(!showPw)}>
              <Feather name={showPw ? "eye-off" : "eye"} size={18} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.btn, { opacity: loading ? 0.7 : 1 }]}
            onPress={handleRegister}
            disabled={loading}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={["#6366f1", "#8b5cf6"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.btnGradient}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.btnText}>Create Account</Text>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={() => router.back()} style={styles.switchRow}>
          <Text style={{ color: "rgba(255,255,255,0.6)", fontSize: 15 }}>
            {"Already have an account? "}
            <Text style={{ color: "#818cf8", fontFamily: "Inter_600SemiBold" }}>
              Sign In
            </Text>
          </Text>
        </TouchableOpacity>
      </KeyboardAwareScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1 },
  content: { paddingHorizontal: 24, gap: 20 },
  backBtn: { width: 40, height: 40, justifyContent: "center" },
  header: { alignItems: "center", gap: 12, paddingVertical: 8 },
  iconContainer: {
    width: 64,
    height: 64,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  appName: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    color: "#fff",
  },
  card: {
    borderRadius: 20,
    padding: 20,
    gap: 14,
    borderWidth: 1,
  },
  errorBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
  },
  errorText: {
    color: "#ef4444",
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 52,
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
  },
  btn: { borderRadius: 12, overflow: "hidden" },
  btnGradient: {
    height: 52,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  switchRow: { alignItems: "center" },
});
