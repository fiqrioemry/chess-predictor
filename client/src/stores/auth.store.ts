import { create } from "zustand";
import type { AuthUser } from "@/features/auth/auth.types";

type AuthState = {
  user: AuthUser | null;
  permissions: string[];
  isAuthenticated: boolean;
  // False until the first GET /auth/me settles, so route guards do not flash the login page.
  isBootstrapped: boolean;
  setAuth: (payload: { user: AuthUser; permissions: string[] }) => void;
  clearAuth: () => void;
  can: (permission: string) => boolean;
  canAny: (permissions: string[]) => boolean;
  canAll: (permissions: string[]) => boolean;
};

const has = (granted: string[], permission: string) => granted.includes("*") || granted.includes(permission);

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  permissions: [],
  isAuthenticated: false,
  isBootstrapped: false,

  setAuth: ({ user, permissions }) => set({ user, permissions, isAuthenticated: true, isBootstrapped: true }),
  clearAuth: () => set({ user: null, permissions: [], isAuthenticated: false, isBootstrapped: true }),

  can: (permission) => has(get().permissions, permission),
  canAny: (permissions) => permissions.some((p) => has(get().permissions, p)),
  canAll: (permissions) => permissions.every((p) => has(get().permissions, p)),
}));
