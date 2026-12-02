/**
 * VocodeAI Backend URL Configuration
 * Uses same-origin relative paths so all requests go through the frontend proxy
 * (Vite dev/preview proxy locally, Vercel/Nginx proxy in production) without
 * exposing the underlying backend URL in the browser.
 */

export const getBackendUrl = () => {
  return "";
};

export const getWsUrl = (path = "") => {
  if (typeof window === "undefined") return "";
  const normalizedPath = path ? (path.startsWith("/") ? path : `/${path}`) : "";

  const envWsUrl = import.meta.env?.VITE_WS_URL;
  if (envWsUrl) {
    return `${String(envWsUrl).replace(/\/+$/, "")}${normalizedPath}`;
  }

  const host = window.location.hostname;
  const isLocal = host === "localhost" || host === "127.0.0.1";
  if (isLocal) {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${window.location.host}${normalizedPath}`;
  }

  // Vercel rewrites do not proxy WebSockets; connect directly to the API/WS host in production
  const prodWsHost =
    host === "api.vocodeai.com" ? window.location.host : "api.vocodeai.com";
  return `wss://${prodWsHost}${normalizedPath}`;
};

export const BACKEND_URL = getBackendUrl();
export default BACKEND_URL;

