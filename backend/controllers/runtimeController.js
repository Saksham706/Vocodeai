import { getAuthorizedWorkspace } from "../utils/workspaceAccess.js";
import { execInWorkspace } from "../sandbox/execService.js";
import { ensureWorkspace } from "../services/fileService.js";

const JAVA_SDKMAN_MAP = {
  "8": "8.0.432-tem",
  "11": "11.0.25-tem",
  "17": "17.0.13-tem",
  "21": "21.0.5-tem",
};

function sanitizeVersion(v) {
  return String(v || "").replace(/[^a-zA-Z0-9._@-]/g, "").trim();
}

/* ========== GET WORKSPACE RUNTIMES & DETECTED VERSIONS ========== */
export async function getWorkspaceRuntimes(req, res) {
  try {
    const { workspaceId } = req.params;
    const access = await getAuthorizedWorkspace(workspaceId, req.user.id);
    if (!access) {
      return res.status(403).json({ error: "Access denied" });
    }

    const ws = access.workspace;
    const workspacePath = ensureWorkspace(access.ownerId, workspaceId);

    let detected = {};
    try {
      const cmd = [
        "export MISE_DATA_DIR=/usr/local/mise",
        "export SDKMAN_DIR=/usr/local/sdkman",
        '[ -s "$SDKMAN_DIR/bin/sdkman-init.sh" ] && . "$SDKMAN_DIR/bin/sdkman-init.sh"',
        'export PATH="/usr/local/mise/shims:/usr/local/sdkman/candidates/java/current/bin:$PATH"',
        'echo "NODE=$(node -v 2>/dev/null || echo none)"',
        'echo "JAVA=$(java -version 2>&1 | head -n 1 || echo none)"',
        'echo "PYTHON=$(python3 --version 2>/dev/null || echo none)"',
        'echo "GO=$(go version 2>/dev/null || echo none)"',
        'echo "MISE=$(mise --version 2>/dev/null || echo none)"',
        'echo "SDKMAN=$(sdk version 2>/dev/null | head -n 1 || echo none)"',
      ].join("; ");

      const result = await execInWorkspace({
        userId: access.ownerId,
        workspaceId,
        workspacePath,
        command: cmd,
      });

      const out = result?.output || result?.stdout || "";
      for (const line of out.split(/\r?\n/)) {
        const idx = line.indexOf("=");
        if (idx > 0) {
          const k = line.slice(0, idx).trim().toLowerCase();
          const val = line.slice(idx + 1).trim();
          detected[k] = val;
        }
      }
    } catch {
      // Container may not be started yet
    }

    res.json({
      runtimes: ws.runtimes || { node: "20", java: "17", python: "system", go: "" },
      detected,
    });
  } catch (err) {
    console.error("GET RUNTIMES ERROR:", err);
    res.status(500).json({ error: "Failed to load runtime versions" });
  }
}

/* ========== INSTALL & ACTIVATE RUNTIME VERSION (mise + SDKMAN!) ========== */
export async function installWorkspaceRuntime(req, res) {
  try {
    const { workspaceId } = req.params;
    const { tool, version, manager } = req.body;

    const access = await getAuthorizedWorkspace(workspaceId, req.user.id, {
      requireWrite: true,
    });
    if (!access) {
      return res.status(403).json({ error: "Write access denied" });
    }

    const cleanTool = sanitizeVersion(tool).toLowerCase();
    const cleanVersion = sanitizeVersion(version);
    if (!cleanTool || !cleanVersion) {
      return res.status(400).json({ error: "Tool and version are required" });
    }

    const workspacePath = ensureWorkspace(access.ownerId, workspaceId);
    let installCmd = "";

    if (cleanTool === "java" && manager !== "mise") {
      const sdkCandidate = JAVA_SDKMAN_MAP[cleanVersion] || cleanVersion;
      installCmd = [
        "export SDKMAN_DIR=/usr/local/sdkman",
        'if [ -s "$SDKMAN_DIR/bin/sdkman-init.sh" ]; then',
        '  . "$SDKMAN_DIR/bin/sdkman-init.sh"',
        `  yes n | sdk install java ${sdkCandidate} || true`,
        `  sdk default java ${sdkCandidate}`,
        `  java -version`,
        "else",
        `  export MISE_DATA_DIR=/usr/local/mise`,
        `  mise use java@temurin-${cleanVersion} || mise use java@${cleanVersion}`,
        "fi",
      ].join("\n");
    } else {
      installCmd = [
        "export MISE_DATA_DIR=/usr/local/mise",
        "export MISE_CACHE_DIR=/usr/local/mise/cache",
        'export PATH="/usr/local/mise/shims:$PATH"',
        `mise use ${cleanTool}@${cleanVersion}`,
        `mise reshim`,
      ].join("\n");
    }

    const result = await execInWorkspace({
      userId: access.ownerId,
      workspaceId,
      workspacePath,
      command: installCmd,
    });

    const ws = access.workspace;
    if (!ws.runtimes) ws.runtimes = {};
    if (["node", "java", "python", "go"].includes(cleanTool)) {
      ws.runtimes[cleanTool] = cleanVersion;
      ws.markModified("runtimes");
      await ws.save();
    }

    res.json({
      success: true,
      tool: cleanTool,
      version: cleanVersion,
      runtimes: ws.runtimes,
      output: result?.output || result?.stdout || "Runtime updated.",
    });
  } catch (err) {
    console.error("INSTALL RUNTIME ERROR:", err);
    res.status(500).json({ error: err.message || "Failed to install runtime version" });
  }
}
