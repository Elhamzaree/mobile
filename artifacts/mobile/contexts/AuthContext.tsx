import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { setAuthTokenGetter, setBaseUrl } from "@workspace/api-client-react";

const API_BASE = `https://${process.env.EXPO_PUBLIC_DOMAIN}`;
setBaseUrl(API_BASE);

export interface UserProfile {
  id: number;
  email: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  statusText: string | null;
  isOnline: boolean;
  role: string;
}

interface AuthState {
  token: string | null;
  user: UserProfile | null;
  isLoading: boolean;
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  register: (data: {
    email: string;
    password: string;
    username: string;
    displayName: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (user: UserProfile) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const TOKEN_KEY = "elhamchat_jwt";

async function secureGet(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
  }
  return SecureStore.getItemAsync(key);
}

async function secureSet(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
    return;
  }
  return SecureStore.setItemAsync(key, value);
}

async function secureDelete(key: string): Promise<void> {
  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") localStorage.removeItem(key);
    return;
  }
  return SecureStore.deleteItemAsync(key);
}

async function apiFetch(path: string, options?: RequestInit) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...options?.headers },
    ...options,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Request failed");
  return json;
}

async function registerPushToken(authToken: string) {
  if (Platform.OS === "web") return;
  try {
    const { default: Notifications } = await import("expo-notifications");
    const permResult = await Notifications.getPermissionsAsync();
    const granted = (permResult as any).granted ?? (permResult as any).status === "granted";
    if (!granted) {
      const reqResult = await Notifications.requestPermissionsAsync();
      const nowGranted = (reqResult as any).granted ?? (reqResult as any).status === "granted";
      if (!nowGranted) return;
    }

    const tokenData = await Notifications.getExpoPushTokenAsync();
    await apiFetch("/api/push-tokens", {
      method: "POST",
      headers: { Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ token: tokenData.data }),
    });

    // Set notification handler for foreground display
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });

    // Handle notification tap — deep-link to the relevant chat
    Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as Record<string, unknown>;
      if (data?.friendId) {
        const { router } = require("expo-router");
        router.push(`/chat/${data.friendId}`);
      }
    });
  } catch {
    // Non-critical: push token registration failure should not block login
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    token: null,
    user: null,
    isLoading: true,
  });

  useEffect(() => {
    secureGet(TOKEN_KEY).then(async (token) => {
      if (token) {
        try {
          const user = await apiFetch("/api/auth/me", {
            headers: { Authorization: `Bearer ${token}` },
          });
          setState({ token, user, isLoading: false });
        } catch {
          await secureDelete(TOKEN_KEY);
          setState({ token: null, user: null, isLoading: false });
        }
      } else {
        setState({ token: null, user: null, isLoading: false });
      }
    });
  }, []);

  useEffect(() => {
    setAuthTokenGetter(() => state.token);
  }, [state.token]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    await secureSet(TOKEN_KEY, data.token);
    setState({ token: data.token, user: data.user, isLoading: false });
    registerPushToken(data.token);
  }, []);

  const register = useCallback(
    async (body: {
      email: string;
      password: string;
      username: string;
      displayName: string;
    }) => {
      const data = await apiFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(body),
      });
      await secureSet(TOKEN_KEY, data.token);
      setState({ token: data.token, user: data.user, isLoading: false });
      registerPushToken(data.token);
    },
    []
  );

  const logout = useCallback(async () => {
    // Unregister push token before clearing session
    if (Platform.OS !== "web") {
      try {
        const currentToken = await secureGet(TOKEN_KEY);
        const { default: Notifications } = await import("expo-notifications");
        const tokenData = await Notifications.getExpoPushTokenAsync().catch(() => null);
        if (tokenData?.data && currentToken) {
          await apiFetch("/api/push-tokens", {
            method: "DELETE",
            headers: { Authorization: `Bearer ${currentToken}` },
            body: JSON.stringify({ token: tokenData.data }),
          }).catch(() => {});
        }
      } catch {
        // Non-critical
      }
    }
    await secureDelete(TOKEN_KEY);
    setState({ token: null, user: null, isLoading: false });
  }, []);

  const updateUser = useCallback((user: UserProfile) => {
    setState((s) => ({ ...s, user }));
  }, []);

  return (
    <AuthContext.Provider
      value={{ ...state, login, register, logout, updateUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be inside AuthProvider");
  return ctx;
}
