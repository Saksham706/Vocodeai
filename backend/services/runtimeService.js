import { execInWorkspace } from "../sandbox/execService.js";
import { ensureWorkspace } from "./fileService.js";
import Workspace from "../models/Workspace.js";

const JAVA_SDKMAN_MAP = {
  "8": "8.0.432-tem",
  "11": "11.0.25-tem",
  "17": "17.0.13-tem",
  "21": "21.0.5-tem",
};

const TOOL_ALIASES = {
  nodejs: "node",
  "node.js": "node",
  js: "node",
  javascript: "node",
  npm: "node",
  py: "python",
  python3: "python",
  jdk: "java",
  openjdk: "java",
  golang: "go",
};

export function sanitizeVersion(v) {
  return String(v || "").replace(/[^a-zA-Z0-9._@-]/g, "").trim();
}

export function normalizeRuntimeTool(tool) {
  const cleaned = sanitizeVersion(tool).toLowerCase();
  return TOOL_ALIASES[cleaned] || cleaned;
}

export function normalizeRuntimeVersion(version) {
  let v = sanitizeVersion(version);
  // Strip leading 'v' from versions like 'v17' or 'v20.10.0'
  if (/^v\d/i.test(v)) {
    v = v.slice(1);
  }
  return v;
}

/**
 * Installs and activates a runtime version (node, python, java, go, etc.)
 * inside the workspace container via mise / SDKMAN! and persists it to MongoDB.
 */
export async function installRuntimeForWorkspace({
  userId,
  workspaceId,
  tool,
  version,
  manager,
}) {
  const cleanTool = normalizeRuntimeTool(tool);
  const cleanVersion = normalizeRuntimeVersion(version);

  if (!cleanTool || !cleanVersion) {
    throw new Error("Tool and version are required (e.g. node 17, python 3.11).");
  }

  const workspacePath = ensureWorkspace(userId, workspaceId);
  let installCmd = "";

  if (cleanTool === "java" && manager !== "mise") {
    const sdkCandidate = JAVA_SDKMAN_MAP[cleanVersion] || cleanVersion;
    installCmd = [
      "export SDKMAN_DIR=/usr/local/sdkman",
      'if [ -s "$SDKMAN_DIR/bin/sdkman-init.sh" ]; then',
      '  . "$SDKMAN_DIR/bin/sdkman-init.sh"',
      `  yes n | sdk install java ${sdkCandidate} || true`,
      `  sdk default java ${sdkCandidate}`,
      "  java -version",
      "else",
      "  export MISE_DATA_DIR=/usr/local/mise",
      '  export PATH="/usr/local/mise/shims:$PATH"',
      `  mise use java@temurin-${cleanVersion} || mise use java@${cleanVersion}`,
      "  java -version",
      "fi",
    ].join("\n");
  } else {
    const versionCheckCmd =
      cleanTool === "node"
        ? "node -v"
        : cleanTool === "python"
        ? "python3 --version || python --version"
        : cleanTool === "go"
        ? "go version"
        : `${cleanTool} --version || true`;

    installCmd = [
      "export MISE_DATA_DIR=/usr/local/mise",
      "export MISE_CACHE_DIR=/usr/local/mise/cache",
      'export PATH="/usr/local/mise/shims:$PATH"',
      `mise use -g ${cleanTool}@${cleanVersion} || mise use ${cleanTool}@${cleanVersion}`,
      "mise reshim",
      'grep -q "set +h" /etc/vocode_bashrc 2>/dev/null || sed -i "1i set +h" /etc/vocode_bashrc 2>/dev/null || true',
      versionCheckCmd,
    ].join("\n");
  }

  const result = await execInWorkspace({
    userId,
    workspaceId,
    workspacePath,
    command: installCmd,
  });

  const ws = await Workspace.findById(workspaceId);
  if (ws) {
    if (!ws.runtimes) ws.runtimes = {};
    if (["node", "java", "python", "go"].includes(cleanTool)) {
      ws.runtimes[cleanTool] = cleanVersion;
      ws.markModified("runtimes");
      await ws.save();
    }
  }

  return {
    success: result?.success !== false,
    tool: cleanTool,
    version: cleanVersion,
    runtimes: ws?.runtimes || { [cleanTool]: cleanVersion },
    output: result?.output || result?.stdout || `Installed ${cleanTool}@${cleanVersion}.`,
    error: result?.error || null,
  };
}
