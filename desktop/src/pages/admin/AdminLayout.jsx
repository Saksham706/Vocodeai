import { useState, useEffect } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import {
  LayoutDashboard, Users, CreditCard, FolderOpen,
  BarChart2, Megaphone, Server, LogOut, ShieldCheck, ArrowLeft, LifeBuoy,
} from "lucide-react";
import "../../styles/admin.css";

const NAV = [
  {
    label: "MAIN",
    items: [
      { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true },
    ],
  },
  {
    label: "USERS & BILLING",
    items: [
      { to: "/admin/users", label: "Users", icon: Users },
      { to: "/admin/subscriptions", label: "Subscriptions", icon: CreditCard },
    ],
  },
  {
    label: "DATA & INSIGHTS",
    items: [
      { to: "/admin/workspaces", label: "Workspaces", icon: FolderOpen },
      { to: "/admin/analytics", label: "Analytics", icon: BarChart2 },
    ],
  },
  {
    label: "PLATFORM",
    items: [
      { to: "/admin/announcements", label: "Announcements", icon: Megaphone },
      { to: "/admin/support", label: "Support & Feedback", icon: LifeBuoy },
      { to: "/admin/system", label: "System Health", icon: Server },
    ],
  },
];

export default function AdminLayout() {
  const { user, accessToken, logout } = useAuth();
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);

  // Guard: redirect non-admins
  useEffect(() => {
    if (!accessToken) {
      navigate("/", { replace: true });
      return;
    }
    const stored = localStorage.getItem("user");
    const u = stored ? JSON.parse(stored) : null;
    if (!u?.isAdmin) {
      navigate("/dashboard", { replace: true });
      return;
    }
    setChecking(false);
  }, [accessToken, navigate]);

  if (checking) {
    return (
      <div className="admin-loading" style={{ minHeight: "100vh", background: "var(--admin-bg)" }}>
        <ShieldCheck size={20} style={{ color: "var(--admin-accent)" }} /> Verifying admin access…
      </div>
    );
  }

  return (
    <div className="admin-layout">
      {/* Sidebar */}
      <aside className="admin-sidebar">
        <div className="admin-sidebar-logo">
          <img src="/vcode-light.png" alt="Vocodeai" className="admin-logo-img" />
          <span className="admin-sidebar-badge">Admin</span>
        </div>

        <nav className="admin-nav">
          {NAV.map((section) => (
            <div key={section.label}>
              <div className="admin-nav-section">{section.label}</div>
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    "admin-nav-item" + (isActive ? " active" : "")
                  }
                >
                  <item.icon size={16} />
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="admin-sidebar-footer">
          <div style={{ marginBottom: 10, fontSize: 12 }}>
            Signed in as
            <div style={{ color: "var(--admin-text)", fontWeight: 700, wordBreak: "break-all", marginTop: 2 }}>
              {user?.email}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <button
              className="admin-btn admin-btn-ghost admin-btn-sm w-full"
              onClick={() => navigate("/dashboard")}
            >
              <ArrowLeft size={13} /> Back to App
            </button>
            <button
              className="admin-btn admin-btn-danger admin-btn-sm w-full"
              onClick={() => {
                logout();
                navigate("/");
              }}
            >
              <LogOut size={13} /> Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="admin-main">
        <Outlet />
      </div>
    </div>
  );
}
