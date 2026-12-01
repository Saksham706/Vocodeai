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
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const normalizedPath = path ? (path.startsWith("/") ? path : `/${path}`) : "";
  return `${protocol}//${window.location.host}${normalizedPath}`;
};

export const BACKEND_URL = getBackendUrl();
export default BACKEND_URL;

