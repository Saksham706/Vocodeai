const { execSync } = require("child_process");

if (process.platform === "win32") {
  try {
    execSync('taskkill /F /IM "Vocodeai.exe" /T', { stdio: "ignore" });
    console.log("[pre-dist] Closed running Vocodeai.exe instance.");
  } catch {
    // No running instance
  }
}
