/**
 * Vocodeai Desktop Backend URL Configuration
 * Uses same-origin relative paths so HTTP requests go through the Electron
 * local proxy (or Vite dev proxy) to the deployed AWS backend (https://api.vocodeai.com),
 * while WebSockets connect directly to wss://api.vocodeai.com.
 */

export const getBackendUrl = () => {
  return "";
};

export const getWsUrl = (path = "") => {
  if (typeof window === "undefined") return "";
  const normalizedPath = path ? (path.startsWith("/") ? path : `/${path}`) : "";

  const electronWsUrl = window.electronAPI?.wsUrl;
  if (electronWsUrl) {
    return `${String(electronWsUrl).replace(/\/+$/, "")}${normalizedPath}`;
  }

  const envWsUrl = import.meta.env?.VITE_WS_URL;
  if (envWsUrl) {
    return `${String(envWsUrl).replace(/\/+$/, "")}${normalizedPath}`;
  }

  const host = window.location.hostname;
  const isLocal = host === "localhost" || host === "127.0.0.1";
  if (isLocal && !window.electronAPI?.isElectron) {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${window.location.host}${normalizedPath}`;
  }

  const prodWsHost =
    host === "api.vocodeai.com" ? window.location.host : "api.vocodeai.com";
  return `wss://${prodWsHost}${normalizedPath}`;
};

export const BACKEND_URL = getBackendUrl();
export default BACKEND_URL;
