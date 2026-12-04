import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import api, { getTokenExpiryMs, refreshAccessToken } from "../utils/api";

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [accessToken, setAccessToken] = useState(() => {
    return localStorage.getItem("accessToken") || null;
  });

  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("user");
    try {
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [loading, setLoading] = useState(() => {
    if (typeof window !== "undefined" && window.location.pathname.startsWith("/oauth-success")) {
      return false;
    }
    return true;
  });

  /* ================= AUTO REFRESH & PROFILE SYNC ON APP LOAD ================= */
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.pathname.startsWith("/oauth-success")) {
      setLoading(false);
      return;
    }

    let isMounted = true;

    const checkAuth = async () => {
      const storedToken = localStorage.getItem("accessToken");
      const hasSession = localStorage.getItem("vocode_has_session") === "1";

      if (!storedToken && !hasSession) {
        if (isMounted) setLoading(false);
        return;
      }

      try {
        // If stored token exists, attempt to verify it with /auth/profile
        if (storedToken) {
          try {
            const { data } = await api.get("/auth/profile", {
              headers: { Authorization: `Bearer ${storedToken}` },
            });
            if (isMounted && data?.user) {
              setUser(data.user);
              localStorage.setItem("user", JSON.stringify(data.user));
              setLoading(false);
              return;
            }
          } catch {
            // Profile call failed, try refresh token cookie
          }
        }

        // Try refresh token endpoint (deduplicated)
        const newToken = await refreshAccessToken();
        if (isMounted && newToken) {
          setAccessToken(newToken);
          try {
            const savedUser = JSON.parse(localStorage.getItem("user") || "null");
            if (savedUser) {
              setUser(savedUser);
            } else {
              const { data } = await api.get("/auth/profile", {
                headers: { Authorization: `Bearer ${newToken}` },
              });
              if (isMounted && data?.user) {
                setUser(data.user);
                localStorage.setItem("user", JSON.stringify(data.user));
              }
            }
          } catch {}
          setLoading(false);
          return;
        }
      } catch (err) {
        const status = err?.response?.status;
        if (isMounted && (status === 401 || status === 403)) {
          setAccessToken(null);
          setUser(null);
          localStorage.removeItem("accessToken");
          localStorage.removeItem("refreshToken");
          localStorage.removeItem("user");
          localStorage.removeItem("vocode_has_session");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    checkAuth();

    return () => {
      isMounted = false;
    };
  }, []);

  /* ================= PROACTIVE SILENT REFRESH (BEFORE 15-MIN EXPIRY) ================= */
  useEffect(() => {
    if (!accessToken) return;

    let timerId = null;
    const scheduleRefresh = () => {
      if (timerId) clearTimeout(timerId);
      const expMs = getTokenExpiryMs(accessToken);
      if (!expMs) return;

      // Refresh 60s before JWT expiry (at ~14m for a 15m token)
      const delayMs = Math.max(5_000, expMs - Date.now() - 60_000);
      timerId = setTimeout(async () => {
        const nextToken = await refreshAccessToken();
        if (!nextToken && localStorage.getItem("accessToken")) {
          // Transient error: retry in 30s without logging out
          timerId = setTimeout(() => {
            refreshAccessToken();
          }, 30_000);
        }
      }, delayMs);
    };

    const handleResume = () => {
      if (document.visibilityState === "hidden") return;
      const expMs = getTokenExpiryMs(localStorage.getItem("accessToken") || accessToken);
      if (!expMs || expMs - Date.now() <= 120_000) {
        refreshAccessToken();
      }
    };

    scheduleRefresh();
    window.addEventListener("focus", handleResume);
    document.addEventListener("visibilitychange", handleResume);

    return () => {
      if (timerId) clearTimeout(timerId);
      window.removeEventListener("focus", handleResume);
      document.removeEventListener("visibilitychange", handleResume);
    };
  }, [accessToken]);

  /* ================= SYNC ACROSS TABS / WINDOWS ================= */
  useEffect(() => {
    const handleStorage = (e) => {
      if (e.key === "user") {
        try {
          setUser(e.newValue ? JSON.parse(e.newValue) : null);
        } catch {}
      }
      if (e.key === "accessToken") {
        setAccessToken(e.newValue || null);
      }
    };

    const handleCustomSync = (e) => {
      if (e.detail?.user !== undefined) {
        setUser(e.detail.user);
      }
      if (e.detail?.accessToken !== undefined) {
        setAccessToken(e.detail.accessToken);
      }
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener("vocode-auth-sync", handleCustomSync);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("vocode-auth-sync", handleCustomSync);
    };
  }, []);

  /* ================= LOGIN ================= */
  const login = useCallback((token, userData, refreshToken) => {
    setAccessToken(token);
    setUser(userData);
    setLoading(false);
    if (token) {
      localStorage.setItem("accessToken", token);
      localStorage.setItem("vocode_has_session", "1");
    }
    if (refreshToken) {
      localStorage.setItem("refreshToken", refreshToken);
    }
    if (userData) {
      localStorage.setItem("user", JSON.stringify(userData));
      window.dispatchEvent(
        new CustomEvent("vocode-auth-sync", {
          detail: { user: userData, accessToken: token },
        })
      );
    }
  }, []);

  /* ================= LOGOUT ================= */
  const logout = useCallback(async () => {
    try {
      const storedRefresh = localStorage.getItem("refreshToken");
      await api.post("/auth/logout", storedRefresh ? { refreshToken: storedRefresh } : {});
    } catch (err) {
      console.warn("Logout error:", err);
    } finally {
      setAccessToken(null);
      setUser(null);
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      localStorage.removeItem("user");
      localStorage.removeItem("vocode_has_session");
      localStorage.removeItem("vocode_ai_provider_config");
      sessionStorage.clear();
      window.dispatchEvent(
        new CustomEvent("vocode-auth-sync", {
          detail: { user: null, accessToken: null },
        })
      );
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        accessToken,
        user,
        login,
        logout,
        loading,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
