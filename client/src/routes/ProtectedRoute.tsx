import { Navigate, Outlet, useLocation } from "react-router-dom";
import { ROUTES } from "@/constants/route.constant";
import { useAuthStore } from "@/stores/auth.store";
import { useSessionKeepAlive } from "@/hooks/useSessionKeepAlive";

/** Signed-in users only. Keeps the session alive while the app is open. */
export default function ProtectedRoute() {
  const location = useLocation();
  const isBootstrapped = useAuthStore((s) => s.isBootstrapped);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  useSessionKeepAlive(isAuthenticated);

  if (!isBootstrapped) return <div className="center-page muted">Loading…</div>;
  if (!isAuthenticated) return <Navigate to={ROUTES.LOGIN} replace state={{ from: location.pathname + location.search }} />;

  return <Outlet />;
}
