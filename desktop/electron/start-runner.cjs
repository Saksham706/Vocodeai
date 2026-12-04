const { spawn } = require("child_process");
const path = require("path");

const ROOT_DIR = path.join(__dirname, "..");
const isWin = process.platform === "win32";
const electronBin = path.join(
  ROOT_DIR,
  "node_modules",
  ".bin",
  isWin ? "electron.cmd" : "electron"
);

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronBin, ["."], {
  cwd: ROOT_DIR,
  stdio: "inherit",
  shell: isWin,
  env,
});

child.on("close", (code) => {
  process.exit(code ?? 0);
});
