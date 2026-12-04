import { execInWorkspace } from "../sandbox/execService.js";
import { ensureWorkspace } from "./fileService.js";
import Workspace from "../models/Workspace.js";

const JAVA_SDKMAN_MAP = {
  "8": "8.0.432-tem",
  "11": "11.0.25-tem",
  "17": "17.0.13-tem",
  "21": "21.0.5-tem",
  "23": "23.0.1-tem",
  lts: "21.0.5-tem",
  latest: "23.0.1-tem",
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
    const isLatest = cleanVersion === "latest";
    const sdkCandidate = JAVA_SDKMAN_MAP[cleanVersion] || cleanVersion;
    const miseTarget = isLatest
      ? '$(mise ls-remote java 2>/dev/null | grep -E "^temurin-[0-9]+\\." | tail -n 1 || echo "temurin-21")'
      : `temurin-${cleanVersion}`;

    installCmd = [
      "export SDKMAN_DIR=/usr/local/sdkman",
      "export MISE_DATA_DIR=/usr/local/mise",
      "export MISE_CACHE_DIR=/usr/local/mise/cache",
      "export MISE_CONFIG_DIR=/usr/local/mise",
      'export PATH="/usr/local/mise/shims:$PATH"',
      'if [ -s "$SDKMAN_DIR/bin/sdkman-init.sh" ]; then',
      '  . "$SDKMAN_DIR/bin/sdkman-init.sh"',
      isLatest
        ? '  SDK_CANDIDATE=$(sdk list java 2>/dev/null | grep -oE "[0-9]+\\.[0-9]+\\.[0-9]+-tem" | head -n 1); SDK_CANDIDATE=${SDK_CANDIDATE:-21.0.5-tem}'
        : `  SDK_CANDIDATE="${sdkCandidate}"`,
      '  if yes n | sdk install java "$SDK_CANDIDATE" && sdk default java "$SDK_CANDIDATE"; then',
      "    java -version",
      "  else",
      `    mise use -g "java@${miseTarget}" && mise reshim && java -version`,
      "  fi",
      "else",
      `  mise use -g "java@${miseTarget}" || mise use "java@${cleanVersion}"`,
      "  mise reshim",
      "  java -version",
      "fi",
    ].join("\n");
  } else {
    const miseVersion =
      cleanTool === "java" && cleanVersion === "latest"
        ? '$(mise ls-remote java 2>/dev/null | grep -E "^temurin-[0-9]+\\." | tail -n 1 || echo "temurin-21")'
        : cleanTool === "java" && /^\d+$/.test(cleanVersion)
        ? `temurin-${cleanVersion}`
        : cleanVersion;

    const versionCheckCmd =
      cleanTool === "node"
        ? "node -v"
        : cleanTool === "python"
        ? "python3 --version || python --version"
        : cleanTool === "java"
        ? "java -version"
        : cleanTool === "go"
        ? "go version"
        : `${cleanTool} --version || true`;

    installCmd = [
      "export MISE_DATA_DIR=/usr/local/mise",
      "export MISE_CACHE_DIR=/usr/local/mise/cache",
      "export MISE_CONFIG_DIR=/usr/local/mise",
      'export PATH="/usr/local/mise/shims:$PATH"',
      `mise use -g "${cleanTool}@${miseVersion}" || mise use "${cleanTool}@${miseVersion}"`,
      "mise reshim",
      versionCheckCmd,
    ].join("\n");
  }

  const result = await execInWorkspace({
    userId,
    workspaceId,
    workspacePath,
    command: installCmd,
  });

  const rawOutput = result?.output || result?.stdout || "";
  const hasExplicitFailure =
    result?.success === false ||
    /Stop!\s+java\s+.*\s+is\s+not\s+available/i.test(rawOutput) ||
    /is\s+not\s+installed/i.test(rawOutput) && !/openjdk version|java version/i.test(rawOutput);

  const succeeded = result?.success !== false && !hasExplicitFailure;

  const ws = await Workspace.findById(workspaceId);
  if (ws && succeeded) {
    if (!ws.runtimes) ws.runtimes = {};
    if (["node", "java", "python", "go"].includes(cleanTool)) {
      ws.runtimes[cleanTool] = cleanVersion;
      ws.markModified("runtimes");
      await ws.save();
    }
  }

  return {
    success: succeeded,
    tool: cleanTool,
    version: cleanVersion,
    runtimes: ws?.runtimes || { [cleanTool]: cleanVersion },
    output: rawOutput || `Installed ${cleanTool}@${cleanVersion}.`,
    error: result?.error || (succeeded ? null : rawOutput || "Failed to install runtime"),
  };
}
