import React, { lazy, Suspense, useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import PageMeta from "./components/common/PageMeta";
import VocodeLogo from "./components/common/VocodeLogo";
import Landing from "./pages/Landing";
import { applyThemeExtension, getActiveThemeExtension } from "./utils/themeRegistry";

// Lazy-loaded non-critical UI & secondary routes for instant first paint
const VocoAssistant = lazy(() => import("./components/mascot/VocoAssistant"));
const Documentation = lazy(() => import("./pages/Documentation"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Workspace = lazy(() => import("./pages/Workspace"));
const ResetPassword = lazy(() => import("./auth/ResetPassword"));
const OAuthSuccess = lazy(() => import("./auth/OAuthSuccess"));
const NotFound = lazy(() => import("./pages/NotFound"));

// Admin pages
const AdminLayout        = lazy(() => import("./pages/admin/AdminLayout"));
const AdminOverview      = lazy(() => import("./pages/admin/AdminOverview"));
const AdminUsers         = lazy(() => import("./pages/admin/AdminUsers"));
const AdminUserDetail    = lazy(() => import("./pages/admin/AdminUserDetail"));
const AdminSubscriptions = lazy(() => import("./pages/admin/AdminSubscriptions"));
const AdminWorkspaces    = lazy(() => import("./pages/admin/AdminWorkspaces"));
const AdminAnalytics     = lazy(() => import("./pages/admin/AdminAnalytics"));
const AdminAnnouncements = lazy(() => import("./pages/admin/AdminAnnouncements"));
const AdminSupport       = lazy(() => import("./pages/admin/AdminSupport"));
const AdminSystem        = lazy(() => import("./pages/admin/AdminSystem"));

/* =========================
   PAGE LOADING SKELETON
========================= */
function PageFallback() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "100vh",
        width: "100%",
        backgroundColor: "#020B08",
        color: "#43E65C",
        fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "18px",
        }}
      >
        <div style={{ animation: "vocodeLogoPulse 1.6s ease-in-out infinite" }}>
          <VocodeLogo size={56} glow />
        </div>
        <div
          style={{
            width: "120px",
            height: "2.5px",
            borderRadius: "999px",
            backgroundColor: "rgba(67, 230, 92, 0.16)",
            overflow: "hidden",
            position: "relative",
          }}
        >
          <div
            style={{
              width: "45%",
              height: "100%",
              borderRadius: "999px",
              backgroundColor: "#43E65C",
              animation: "vocodeLoaderSlide 1.1s ease-in-out infinite",
            }}
          />
        </div>
      </div>
      <style>{`
        @keyframes vocodeLogoPulse {
          0%, 100% { transform: scale(1); opacity: 0.9; }
          50% { transform: scale(1.06); opacity: 1; }
        }
        @keyframes vocodeLoaderSlide {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(260%); }
        }
      `}</style>
    </div>
  );
}

/* =========================
   PROTECTED ROUTE
========================= */
function ProtectedRoute({ children }) {
  const { accessToken, loading } = useAuth();

  if (loading) return <PageFallback />;

  if (!accessToken) {
    return <Navigate to="/?auth=login" replace />;
  }

  return children;
}

/* =========================
   PUBLIC ROUTE
========================= */
function PublicRoute({ children }) {
  const { accessToken, loading } = useAuth();

  if (loading) return <PageFallback />;

  if (accessToken) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

/* =========================
   WORKSPACE ROUTE FALLBACK
   Resolves /workspace to /workspace/:recentId or /dashboard
========================= */
function WorkspaceRedirect() {
  const { accessToken } = useAuth();
  const [target, setTarget] = useState(() => {
    const recent = localStorage.getItem("vocode_recent_workspace");
    return recent ? { path: "/workspace/editor", state: { workspaceId: recent } } : null;
  });
  const [loading, setLoading] = useState(!target);

  useEffect(() => {
    if (target) return;
    if (!accessToken) {
      setLoading(false);
      return;
    }
    Promise.all([
      import("./services/workspaceApi"),
      import("./utils/workspaceUrl"),
    ])
      .then(([{ listWorkspaces }, { getWorkspaceNavTarget }]) =>
        listWorkspaces(accessToken).then((list) => {
          if (Array.isArray(list) && list.length > 0) {
            setTarget(getWorkspaceNavTarget(list[0]));
          } else {
            setTarget({ path: "/dashboard" });
          }
        })
      )
      .catch(() => setTarget({ path: "/dashboard" }))
      .finally(() => setLoading(false));
  }, [accessToken, target]);

  if (target) {
    return <Navigate to={target.path} state={target.state} replace />;
  }
  if (loading) {
    return <PageFallback />;
  }
  return <Navigate to="/dashboard" replace />;
}

function AppExtras({ mountExtras }) {
  const { pathname } = useLocation();
  const { accessToken } = useAuth();
  const isAdmin = pathname.startsWith("/admin");
  const isLanding = pathname === "/";
  const [vocoEnabled, setVocoEnabled] = useState(
    () => localStorage.getItem("vocode_voco_disabled") !== "1"
  );

  useEffect(() => {
    const syncVoco = () => {
      setVocoEnabled(localStorage.getItem("vocode_voco_disabled") !== "1");
    };
    window.addEventListener("vocode-voco-toggle", syncVoco);
    window.addEventListener("storage", syncVoco);
    return () => {
      window.removeEventListener("vocode-voco-toggle", syncVoco);
      window.removeEventListener("storage", syncVoco);
    };
  }, []);

  useEffect(() => {
    if (isAdmin) {
      document.body.classList.add("admin-plain-cursor");
    } else {
      document.body.classList.remove("admin-plain-cursor");
    }
    return () => document.body.classList.remove("admin-plain-cursor");
  }, [isAdmin]);

  if (!mountExtras || isAdmin || isLanding || !accessToken || !vocoEnabled) return null;

  return (
    <Suspense fallback={null}>
      <VocoAssistant />
    </Suspense>
  );
}

export default function App() {
  const [mountExtras, setMountExtras] = useState(false);

  // Enforce dark theme across the whole website on initial load
  useEffect(() => {
    localStorage.setItem("vocode_theme", "dark");
    document.documentElement.setAttribute("data-theme", "dark");
    document.body.setAttribute("data-theme", "dark");
    const activeTheme = getActiveThemeExtension();
    if (activeTheme) {
      applyThemeExtension(activeTheme);
    }

    // Defer non-critical floating widgets until after first paint
    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      const id = window.requestIdleCallback(() => setMountExtras(true), { timeout: 1200 });
      return () => window.cancelIdleCallback(id);
    }
    const timer = setTimeout(() => setMountExtras(true), 250);
    return () => clearTimeout(timer);
  }, []);

  return (
    <AuthProvider>
      <BrowserRouter>
        {/* Dynamic SEO Meta & Title Manager */}
        <PageMeta />

        <AppExtras mountExtras={mountExtras} />

        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/docs" element={<Documentation />} />

            <Route
              path="/login"
              element={<Navigate to="/?auth=login" replace />}
            />

            <Route
              path="/signup"
              element={<Navigate to="/?auth=signup" replace />}
            />

            <Route
              path="/forgot"
              element={<Navigate to="/?auth=forgot" replace />}
            />

            <Route
              path="/reset"
              element={
                <PublicRoute>
                  <ResetPassword />
                </PublicRoute>
              }
            />

            <Route path="/oauth-success" element={<OAuthSuccess />} />

            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />

            <Route
              path="/workspace"
              element={
                <ProtectedRoute>
                  <WorkspaceRedirect />
                </ProtectedRoute>
              }
            />

            <Route
              path="/workspace/:id"
              element={
                <ProtectedRoute>
                  <Workspace />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<NotFound />} />

            {/* ── Admin Panel ── */}
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminOverview />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="users/:id" element={<AdminUserDetail />} />
              <Route path="subscriptions" element={<AdminSubscriptions />} />
              <Route path="workspaces" element={<AdminWorkspaces />} />
              <Route path="analytics" element={<AdminAnalytics />} />
              <Route path="announcements" element={<AdminAnnouncements />} />
              <Route path="support" element={<AdminSupport />} />
              <Route path="system" element={<AdminSystem />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
