import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query";
import { ROUTES } from "@/constants/route.constant";
import { PERMISSIONS } from "@/constants/permission.constant";
import { useBootstrapAuth } from "@/features/auth/auth.query";
import PublicRoute from "@/routes/PublicRoute";
import ProtectedRoute from "@/routes/ProtectedRoute";
import PermissionRoute from "@/routes/PermissionRoute";
import LoginPage from "@/pages/LoginPage";
import BoardPage from "@/pages/BoardPage";
import AppLayout from "@/components/AppLayout";

function AppRoutes() {
  useBootstrapAuth();

  return (
    <Routes>
      <Route element={<PublicRoute />}>
        <Route path={ROUTES.LOGIN} element={<LoginPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<PermissionRoute permission={PERMISSIONS.PREDICTION_USE} />}>
          <Route element={<AppLayout />}>
            <Route path={ROUTES.HOME} element={<BoardPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
