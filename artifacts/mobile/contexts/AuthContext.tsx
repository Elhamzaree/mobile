import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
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

const TOKEN_KEY = "elhamchat_token";

async function apiFetch(path: string, options?: RequestInit) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...options?.headers },
    ...options,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Request failed");
  return json;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    token: null,
    user: null,
    isLoading: true,
  });

  useEffect(() => {
    AsyncStorage.getItem(TOKEN_KEY).then(async (token) => {
      if (token) {
        try {
          const user = await apiFetch("/api/auth/me", {
            headers: { Authorization: `Bearer ${token}` },
          });
          setState({ token, user, isLoading: false });
        } catch {
          await AsyncStorage.removeItem(TOKEN_KEY);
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
    await AsyncStorage.setItem(TOKEN_KEY, data.token);
    setState({ token: data.token, user: data.user, isLoading: false });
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
      await AsyncStorage.setItem(TOKEN_KEY, data.token);
      setState({ token: data.token, user: data.user, isLoading: false });
    },
    []
  );

  const logout = useCallback(async () => {
    await AsyncStorage.removeItem(TOKEN_KEY);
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
