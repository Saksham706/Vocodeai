import axios from "axios";
import { BACKEND_URL } from "../config/apiConfig";

const api = axios.create({
  baseURL: `${BACKEND_URL}/api`,
  withCredentials: true,
});

let refreshPromise = null;

export function getTokenExpiryMs(token) {
  if (!token || typeof token !== "string") return null;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload = JSON.parse(atob(padded));
    return typeof payload?.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

export async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const storedRefresh = localStorage.getItem("refreshToken");
      const { data } = await axios.post(
        `${BACKEND_URL}/api/auth/refresh-token`,
        storedRefresh ? { refreshToken: storedRefresh } : {},
        { withCredentials: true }
      );

      if (!data?.accessToken) {
        throw new Error("No access token returned");
      }

      localStorage.setItem("accessToken", data.accessToken);
      localStorage.setItem("vocode_has_session", "1");
      if (data.refreshToken) {
        localStorage.setItem("refreshToken", data.refreshToken);
      }

      let nextUser = data.user || null;
      if (nextUser) {
        try {
          const prev = JSON.parse(localStorage.getItem("user") || "null");
          if (prev && typeof prev === "object") {
            nextUser = { ...prev, ...nextUser };
          }
        } catch {}
        localStorage.setItem("user", JSON.stringify(nextUser));
      }

      window.dispatchEvent(
        new CustomEvent("vocode-auth-sync", {
          detail: {
            accessToken: data.accessToken,
            ...(nextUser ? { user: nextUser } : {}),
          },
        })
      );

      return data.accessToken;
    } catch (err) {
      const status = err?.response?.status;
      if (status === 401 || status === 403) {
        const hadToken = !!localStorage.getItem("accessToken");
        localStorage.removeItem("accessToken");
        localStorage.removeItem("refreshToken");
        localStorage.removeItem("user");
        localStorage.removeItem("vocode_has_session");
        if (hadToken) {
          window.dispatchEvent(
            new CustomEvent("vocode-auth-sync", {
              detail: { user: null, accessToken: null },
            })
          );
        }
      }
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function authFetch(url, options = {}) {
  const buildHeaders = (tokenOverride) => {
    const headers = new Headers(options.headers || {});
    const token = tokenOverride || localStorage.getItem("accessToken");
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    return headers;
  };

  let res = await fetch(url, {
    credentials: "include",
    ...options,
    headers: buildHeaders(),
  });

  if (res.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      res = await fetch(url, {
        credentials: "include",
        ...options,
        headers: buildHeaders(newToken),
      });
    }
  }

  return res;
}

// Automatically attach Bearer token to all requests if present
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("accessToken");
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Intercept 401 Unauthorized responses: silently refresh and retry once before signing out
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const url = originalRequest?.url || "";

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !url.includes("/auth/login") &&
      !url.includes("/auth/signup") &&
      !url.includes("/auth/refresh-token")
    ) {
      originalRequest._retry = true;
      const newToken = await refreshAccessToken();
      if (newToken) {
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      }
    }

    return Promise.reject(error);
  }
);

export default api;