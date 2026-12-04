const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const pkg = require("../package.json");
const outDir = path.join(__dirname, "..", pkg.build?.directories?.output || "release-out");
const setupExe = path.join(outDir, `${pkg.build?.productName || "VocodeAI"} Setup ${pkg.version}.exe`);

if (process.platform === "win32" && fs.existsSync(setupExe)) {
  console.log(`[post-dist] Launching updated installer: ${setupExe}`);
  const child = spawn(setupExe, [], {
    detached: true,
    stdio: "ignore",
  });
  child.unref();
}
