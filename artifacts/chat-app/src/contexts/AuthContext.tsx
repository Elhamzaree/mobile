import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { setAuthTokenGetter, setBaseUrl } from "@workspace/api-client-react";
import { useGetMe, getGetMeQueryKey } from "@workspace/api-client-react";
import type { UserProfile } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";

const API_URL = import.meta.env.VITE_API_URL as string | undefined;
if (API_URL) {
  setBaseUrl(API_URL);
}

setAuthTokenGetter(() => localStorage.getItem("chatsphere_token"));

export interface ExtendedUserProfile extends UserProfile {
  role?: string;
  emailVerified?: boolean;
  isBanned?: boolean;
  isMuted?: boolean;
}

interface AuthContextType {
  user: ExtendedUserProfile | null;
  token: string | null;
  login: (token: string, user: ExtendedUserProfile) => void;
  logout: () => void;
  updateUser: (token: string, user: ExtendedUserProfile) => void;
  isLoading: boolean;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(localStorage.getItem("chatsphere_token"));
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();

  const { data: user, isLoading, isError } = useGetMe({
    query: {
      enabled: !!token,
      retry: false,
      queryKey: getGetMeQueryKey(),
    },
  });

  useEffect(() => {
    if (isError) {
      localStorage.removeItem("chatsphere_token");
      setToken(null);
      setLocation("/login");
    }
  }, [isError, setLocation]);

  const login = (newToken: string, newUser: ExtendedUserProfile) => {
    localStorage.setItem("chatsphere_token", newToken);
    setToken(newToken);
    queryClient.setQueryData(getGetMeQueryKey(), newUser);
    if (!newUser.emailVerified) {
      setLocation("/verify-email");
    } else {
      setLocation("/");
    }
  };

  const updateUser = (newToken: string, newUser: ExtendedUserProfile) => {
    localStorage.setItem("chatsphere_token", newToken);
    setToken(newToken);
    queryClient.setQueryData(getGetMeQueryKey(), newUser);
    if (!newUser.emailVerified) {
      setLocation("/verify-email");
    } else {
      setLocation("/");
    }
  };

  const logout = () => {
    localStorage.removeItem("chatsphere_token");
    setToken(null);
    queryClient.clear();
    setLocation("/login");
  };

  const extendedUser = user as ExtendedUserProfile | undefined;
  const isAdmin = extendedUser?.role === "admin" || extendedUser?.role === "moderator";

  return (
    <AuthContext.Provider
      value={{
        user: extendedUser ?? null,
        token,
        login,
        logout,
        updateUser,
        isLoading: isLoading && !!token,
        isAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
