import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const rawTarget =
    env.BACKEND_PROXY_TARGET || env.VITE_BACKEND_URL || "http://127.0.0.1:8000";
  const backendTarget = rawTarget.replace("://localhost:", "://127.0.0.1:");

  const proxyConfig = {
    "/api": {
      target: backendTarget,
      changeOrigin: true,
    },
    "/preview": {
      target: backendTarget,
      changeOrigin: true,
    },
    "/proxy": {
      target: backendTarget,
      changeOrigin: true,
    },
    "/ws": {
      target: backendTarget,
      ws: true,
      changeOrigin: true,
    },
  };

  return {
    plugins: [react()],
    server: {
      port: 5173,
      host: true,
      proxy: proxyConfig,
    },
    preview: {
      proxy: proxyConfig,
    },
    build: {
    target: "esnext",
    minify: "esbuild",
    cssCodeSplit: true,
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (id.includes("react-router-dom") || id.includes("react-dom") || id.includes("/react/")) {
              return "vendor-react";
            }
            if (id.includes("@monaco-editor")) {
              return "vendor-monaco";
            }
            if (id.includes("xterm")) {
              return "vendor-xterm";
            }
            if (id.includes("lucide-react") || id.includes("react-icons")) {
              return "vendor-icons";
            }
            if (id.includes("xlsx") || id.includes("mammoth") || id.includes("jszip")) {
              return "vendor-doc-viewers";
            }
            if (id.includes("marked") || id.includes("axios") || id.includes("jwt-decode")) {
              return "vendor-utils";
            }
          }
        },
      },
    },
  },
};
});
