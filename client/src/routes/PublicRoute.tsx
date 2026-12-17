import { Navigate, Outlet, useLocation } from "react-router-dom";
import { ROUTES } from "@/constants/route.constant";
import { useAuthStore } from "@/stores/auth.store";

/** Pages for signed-out users (login). Signed-in users go back to where they came from. */
export default function PublicRoute() {
  const location = useLocation();
  const isBootstrapped = useAuthStore((s) => s.isBootstrapped);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  if (!isBootstrapped) return <div className="center-page muted">Loading…</div>;
  if (isAuthenticated) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? ROUTES.HOME} replace />;
  }

  return <Outlet />;
}
