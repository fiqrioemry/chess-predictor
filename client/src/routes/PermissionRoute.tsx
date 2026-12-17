import { Outlet } from "react-router-dom";
import { useAuthStore } from "@/stores/auth.store";
import ForbiddenPage from "@/pages/ForbiddenPage";

/** Renders the nested routes only when the user holds the permission (use inside ProtectedRoute). */
export default function PermissionRoute({ permission }: { permission: string }) {
  const allowed = useAuthStore((s) => s.can(permission));
  return allowed ? <Outlet /> : <ForbiddenPage />;
}
