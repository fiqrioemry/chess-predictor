import { useEffect } from "react";
import { refreshToken } from "@/features/auth/auth.api";
import { SESSION_REFRESH_INTERVAL_MS } from "@/constants/auth.constant";

/**
 * Renews the session every SESSION_REFRESH_INTERVAL_MS while enabled, and right away when the
 * tab becomes visible again after being hidden for longer (timers are throttled in background tabs).
 * A 401 is handled by the axios interceptor (it clears auth); other failures retry on the next tick.
 */
export function useSessionKeepAlive(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;

    let lastRefresh = Date.now();
    const refresh = () => {
      lastRefresh = Date.now();
      refreshToken().catch(() => {});
    };

    const timer = setInterval(refresh, SESSION_REFRESH_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastRefresh >= SESSION_REFRESH_INTERVAL_MS) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled]);
}
