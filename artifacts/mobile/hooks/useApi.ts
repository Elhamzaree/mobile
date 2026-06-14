import { useAuth } from "@/contexts/AuthContext";
import { useCallback } from "react";

const API_BASE = `https://${process.env.EXPO_PUBLIC_DOMAIN}`;

export function useApi() {
  const { token } = useAuth();

  const apiFetch = useCallback(
    async <T = unknown>(path: string, options?: RequestInit): Promise<T> => {
      const res = await fetch(`${API_BASE}${path}`, {
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...options?.headers,
        },
        ...options,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Request failed");
      return json as T;
    },
    [token]
  );

  return { apiFetch };
}
