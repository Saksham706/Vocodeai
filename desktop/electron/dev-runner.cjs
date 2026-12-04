const { spawn } = require("child_process");
const http = require("http");
const path = require("path");

const VITE_PORT = 5173;
const VITE_URL = `http://127.0.0.1:${VITE_PORT}`;
const ROOT_DIR = path.join(__dirname, "..");
const isWin = process.platform === "win32";

const viteProc = spawn(
  isWin ? "npx.cmd" : "npx",
  ["vite", "--port", String(VITE_PORT), "--strictPort"],
  {
    cwd: ROOT_DIR,
    stdio: "inherit",
    shell: isWin,
  }
);

let electronProc = null;

function waitForVite(retries = 60) {
  return new Promise((resolve, reject) => {
    const check = (attempt) => {
      const req = http.get(VITE_URL, (res) => {
        res.resume();
        resolve();
      });
      req.on("error", () => {
        if (attempt >= retries) {
          reject(new Error("Timed out waiting for Vite dev server"));
          return;
        }
        setTimeout(() => check(attempt + 1), 300);
      });
    };
    check(0);
  });
}

function cleanup() {
  if (electronProc && !electronProc.killed) {
    electronProc.kill();
  }
  if (viteProc && !viteProc.killed) {
    viteProc.kill();
  }
}

process.on("SIGINT", () => {
  cleanup();
  process.exit(0);
});

process.on("SIGTERM", () => {
  cleanup();
  process.exit(0);
});

waitForVite()
  .then(() => {
    const electronEnv = {
      ...process.env,
      ELECTRON_RENDERER_URL: VITE_URL,
    };
    delete electronEnv.ELECTRON_RUN_AS_NODE;

    electronProc = spawn(
      isWin ? "npx.cmd" : "npx",
      ["electron", "."],
      {
        cwd: ROOT_DIR,
        stdio: "inherit",
        shell: isWin,
        env: electronEnv,
      }
    );

    electronProc.on("close", (code) => {
      cleanup();
      process.exit(code ?? 0);
    });
  })
  .catch((err) => {
    console.error(err);
    cleanup();
    process.exit(1);
  });
