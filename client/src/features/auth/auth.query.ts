import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth.store";
import { getMe, login, refreshToken } from "@/features/auth/auth.api";

export const authKeys = {
  me: ["auth", "me"] as const,
};

/** Runs once on app start: asks the server who the cookie belongs to and fills the auth store. */
export function useBootstrapAuth() {
  const setAuth = useAuthStore((s) => s.setAuth);
  const clearAuth = useAuthStore((s) => s.clearAuth);

  const query = useQuery({ queryKey: authKeys.me, queryFn: getMe, retry: false, staleTime: Infinity });

  useEffect(() => {
    if (query.data) setAuth(query.data);
    else if (query.isError) clearAuth();
  }, [query.data, query.isError, setAuth, clearAuth]);
}

/** The login response has no permissions, so fetch /auth/me right after to fill the store. */
export function useLogin() {
  const queryClient = useQueryClient();
  const setAuth = useAuthStore((s) => s.setAuth);

  return useMutation({
    mutationFn: async (input: Parameters<typeof login>[0]) => {
      await login(input);
      return getMe();
    },
    onSuccess: (me) => {
      queryClient.setQueryData(authKeys.me, me);
      setAuth(me);
    },
  });
}

export function useRefreshSession() {
  return useMutation({ mutationFn: refreshToken });
}
