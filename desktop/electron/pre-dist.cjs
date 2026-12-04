const { execSync } = require("child_process");

if (process.platform === "win32") {
  try {
    execSync('taskkill /F /IM "VocodeAI.exe" /T', { stdio: "ignore" });
    console.log("[pre-dist] Closed running VocodeAI.exe instance.");
  } catch {
    // No running instance
  }
}
