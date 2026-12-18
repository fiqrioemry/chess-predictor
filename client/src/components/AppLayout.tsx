import { Link, Outlet } from "react-router-dom";
import { Icon } from "@/components/Icon";
import { ROUTES } from "@/constants/route.constant";
import { useAuthStore } from "@/stores/auth.store";

/** Signed-in shell: chess.com-style left navigation plus the page. */
export default function AppLayout() {
  const user = useAuthStore((s) => s.user);

  return (
    <div className="layout">
      <nav className="sidenav" aria-label="Main">
        <Link to={ROUTES.HOME} className="brand">
          <span className="brand-mark" aria-hidden>♞</span>
          <span className="brand-name">Chess Predictor</span>
        </Link>

        <ul className="navlist">
          <li>
            <Link to={ROUTES.HOME} className="navitem active" aria-current="page">
              <Icon name="analysis" size={24} />
              <span>Analysis</span>
            </Link>
          </li>
        </ul>

        {user && (
          <div className="navuser" title={user.email}>
            <span className="navuser-avatar" aria-hidden>{user.name.slice(0, 1).toUpperCase()}</span>
            <span className="navuser-text">
              <strong>{user.name}</strong>
              {/* Role is a display label only; access is decided by permissions. */}
              <small>{user.role === "ADMIN" ? "Admin" : "Member"}</small>
            </span>
          </div>
        )}
      </nav>
      <Outlet />
    </div>
  );
}
