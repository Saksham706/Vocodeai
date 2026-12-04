const { app, BrowserWindow, Menu, shell, session, dialog, nativeImage } = require("electron");
const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const AWS_BACKEND_URL = (process.env.VOCODE_BACKEND_URL || "https://api.vocodeai.com").replace(/\/+$/, "");
const DIST_DIR = path.join(__dirname, "..", "dist");
const ICO_PATH = path.join(__dirname, "..", "public", "icon.ico");
const PNG_ICON_PATH = path.join(__dirname, "..", "public", "icon.png");

function getWindowIcon() {
  if (process.platform === "win32" && fs.existsSync(ICO_PATH)) {
    try {
      const buf = fs.readFileSync(ICO_PATH);
      if (buf.length >= 6 && buf.readUInt16LE(0) === 0 && buf.readUInt16LE(2) === 1) {
        const count = buf.readUInt16LE(4);
        let bestOffset = 0;
        let bestSize = 0;
        let bestWidth = 0;
        for (let i = 0; i < count; i++) {
          const entry = 6 + i * 16;
          if (entry + 16 > buf.length) break;
          const w = buf[entry] || 256;
          const size = buf.readUInt32LE(entry + 8);
          const offset = buf.readUInt32LE(entry + 12);
          if (w >= bestWidth && offset + size <= buf.length) {
            bestWidth = w;
            bestSize = size;
            bestOffset = offset;
          }
        }
        if (bestSize > 0) {
          const img = nativeImage.createFromBuffer(buf.subarray(bestOffset, bestOffset + bestSize));
          if (!img.isEmpty()) return img;
        }
      }
    } catch {
      // Fallback to PNG below
    }
  }
  if (fs.existsSync(PNG_ICON_PATH)) {
    const img = nativeImage.createFromPath(PNG_ICON_PATH);
    if (!img.isEmpty()) return img;
  }
  return fs.existsSync(ICO_PATH) ? nativeImage.createFromPath(ICO_PATH) : undefined;
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

let mainWindow = null;
let localServer = null;

function proxyRequestToBackend(req, res) {
  const targetUrl = new URL(req.url, AWS_BACKEND_URL);
  const client = targetUrl.protocol === "https:" ? https : http;

  const headers = { ...req.headers };
  headers.host = targetUrl.host;
  if (req.headers.origin) {
    headers.origin = "https://vocodeai.com";
  } else {
    delete headers.origin;
  }

  const proxyReq = client.request(
    targetUrl,
    {
      method: req.method,
      headers,
    },
    (proxyRes) => {
      const responseHeaders = { ...proxyRes.headers };
      // Rewrite Set-Cookie domain/samesite so local http://127.0.0.1 accepts session/refresh cookies
      if (Array.isArray(responseHeaders["set-cookie"])) {
        responseHeaders["set-cookie"] = responseHeaders["set-cookie"].map((cookie) =>
          cookie
            .replace(/;\s*Domain=[^;]+/gi, "")
            .replace(/;\s*SameSite=None/gi, "; SameSite=Lax")
            .replace(/;\s*Secure/gi, "")
        );
      }

      res.writeHead(proxyRes.statusCode || 502, responseHeaders);
      proxyRes.pipe(res);
    }
  );

  proxyReq.on("error", (err) => {
    if (!res.headersSent) {
      res.writeHead(502, { "Content-Type": "application/json" });
    }
    res.end(
      JSON.stringify({
        error: "Failed to reach VocodeAI AWS backend",
        details: err.message,
      })
    );
  });

  req.pipe(proxyReq);
}

const LOCAL_SERVER_PORTS = [47831, 47832, 47833, 47834, 47835, 0];

function listenOnPreferredPort(server, ports = LOCAL_SERVER_PORTS, index = 0) {
  return new Promise((resolve, reject) => {
    const port = ports[index] ?? 0;
    const onError = (err) => {
      server.removeListener("listening", onListening);
      if (err.code === "EADDRINUSE" && index + 1 < ports.length) {
        listenOnPreferredPort(server, ports, index + 1).then(resolve, reject);
        return;
      }
      reject(err);
    };
    const onListening = () => {
      server.removeListener("error", onError);
      const address = server.address();
      resolve({ server, port: address.port });
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, "127.0.0.1");
  });
}

function startLocalServer() {
  const server = http.createServer((req, res) => {
      const reqPath = (req.url || "/").split("?")[0];

      // Proxy API, Live Preview, and Proxy endpoints to AWS backend
      if (
        reqPath.startsWith("/api/") ||
        reqPath === "/api" ||
        reqPath.startsWith("/preview/") ||
        reqPath.startsWith("/proxy/")
      ) {
        return proxyRequestToBackend(req, res);
      }

      // Serve static files from dist/
      let safePath = decodeURIComponent(reqPath);
      if (safePath === "/") safePath = "/index.html";

      const resolvedPath = path.normalize(path.join(DIST_DIR, safePath));
      if (!resolvedPath.startsWith(DIST_DIR)) {
        res.writeHead(403);
        return res.end("Forbidden");
      }

      const sendFile = (filePath) => {
        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || "application/octet-stream";
        res.writeHead(200, { "Content-Type": contentType });
        fs.createReadStream(filePath).pipe(res);
      };

      fs.stat(resolvedPath, (err, stats) => {
        if (!err && stats.isFile()) {
          return sendFile(resolvedPath);
        }

        // SPA fallback for React Router routes (/dashboard, /workspace/:id, /oauth-success, etc.)
        const fallbackIndex = path.join(DIST_DIR, "index.html");
        fs.stat(fallbackIndex, (idxErr, idxStats) => {
          if (!idxErr && idxStats.isFile()) {
            return sendFile(fallbackIndex);
          }
          res.writeHead(404, { "Content-Type": "text/plain" });
          res.end("Renderer build not found. Run `npm run build` in desktop/.");
        });
      });
    });

  return listenOnPreferredPort(server);
}

function isAllowedNavigation(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    const host = parsed.hostname.toLowerCase();
    return (
      host === "127.0.0.1" ||
      host === "localhost" ||
      host === "api.vocodeai.com" ||
      host === "vocodeai.com" ||
      host === "www.vocodeai.com" ||
      host === "accounts.google.com" ||
      host.endsWith(".google.com") ||
      host === "github.com" ||
      host.endsWith(".github.com")
    );
  } catch {
    return false;
  }
}

function isOAuthUrl(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    const host = parsed.hostname.toLowerCase();
    return (
      parsed.pathname.includes("/api/auth/google") ||
      parsed.pathname.includes("/api/auth/github") ||
      host === "accounts.google.com" ||
      (host === "github.com" && parsed.pathname.includes("/login/oauth"))
    );
  } catch {
    return false;
  }
}

function createApplicationMenu(win) {
  const template = [
    {
      label: "Vocodeai",
      submenu: [
        { role: "about" },
        { type: "separator" },
        {
          label: "Dashboard",
          accelerator: "CmdOrCtrl+Shift+D",
          click: () => {
            if (win && !win.isDestroyed()) {
              win.webContents.executeJavaScript("window.history.pushState({}, '', '/dashboard'); window.dispatchEvent(new PopStateEvent('popstate'));");
            }
          },
        },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "reload" },
        { role: "forceReload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "Window",
      submenu: [{ role: "minimize" }, { role: "zoom" }, { role: "close" }],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createMainWindow() {
  const rendererUrl = process.env.ELECTRON_RENDERER_URL;
  let startUrl = rendererUrl;

  if (!startUrl) {
    if (!fs.existsSync(path.join(DIST_DIR, "index.html"))) {
      dialog.showErrorBox(
        "VocodeAI Desktop",
        "Built frontend files were not found in desktop/dist. Please run `npm run build` first."
      );
      app.quit();
      return;
    }
    const { server, port } = await startLocalServer();
    localServer = server;
    startUrl = `http://127.0.0.1:${port}`;
  }

  const appIcon = getWindowIcon();

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: "Vocodeai — AI Cloud IDE",
    icon: appIcon,
    backgroundColor: "#020B08",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });

  if (appIcon && process.platform === "win32") {
    mainWindow.setIcon(appIcon);
  }

  createApplicationMenu(mainWindow);

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  // Handle popups (GitHub OAuth popup vs external links)
  mainWindow.webContents.setWindowOpenHandler(({ url, frameName }) => {
    if (frameName === "github_oauth_popup" || isOAuthUrl(url)) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 600,
          height: 760,
          icon: appIcon,
          backgroundColor: "#020B08",
          autoHideMenuBar: true,
          parent: mainWindow,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
          },
        },
      };
    }

    if (url.startsWith("http://127.0.0.1") || url.startsWith("http://localhost")) {
      const isPreviewWindow =
        url.includes("/preview/") || url.includes("/proxy/");
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 1280,
          height: 820,
          icon: appIcon,
          backgroundColor: isPreviewWindow ? "#ffffff" : "#020B08",
          autoHideMenuBar: true,
        },
      };
    }

    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isAllowedNavigation(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(startUrl);
}

if (process.platform === "win32") {
  app.setAppUserModelId("com.vocodeai.desktop");
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    // Allow microphone (Voca AI voice input) and clipboard permissions
    session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
      const allowed = ["media", "microphone", "audioCapture", "clipboard-read", "clipboard-sanitized-write", "notifications"];
      callback(allowed.includes(permission));
    });

    await createMainWindow();

    app.on("activate", async () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        await createMainWindow();
      }
    });
  });

  app.on("before-quit", () => {
    session.defaultSession.cookies.flushStore().catch(() => {});
  });

  app.on("window-all-closed", () => {
    session.defaultSession.cookies.flushStore().catch(() => {});
    if (localServer) {
      localServer.close();
      localServer = null;
    }
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
}
