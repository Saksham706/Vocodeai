import fs from "fs";
import path from "path";
import { getAuthorizedWorkspace } from "../utils/workspaceAccess.js";
import { execInWorkspace } from "../sandbox/execService.js";
import { ensureWorkspace } from "../services/fileService.js";
import { installRuntimeForWorkspace } from "../services/runtimeService.js";
import { installPythonPackages } from "../services/pythonPackageService.js";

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

    const result = await installRuntimeForWorkspace({
      userId: access.ownerId,
      workspaceId,
      tool,
      version,
      manager,
    });

    res.json(result);
  } catch (err) {
    console.error("INSTALL RUNTIME ERROR:", err);
    res.status(500).json({ error: err.message || "Failed to install runtime version" });
  }
}

/* ========== GET INSTALLED PYTHON PACKAGES & requirements.txt ========== */
export async function getWorkspacePythonPackages(req, res) {
  try {
    const { workspaceId } = req.params;
    const access = await getAuthorizedWorkspace(workspaceId, req.user.id);
    if (!access) {
      return res.status(403).json({ error: "Access denied" });
    }

    const workspacePath = ensureWorkspace(access.ownerId, workspaceId);
    const reqPath = path.join(workspacePath, "requirements.txt");
    let requirements = [];
    if (fs.existsSync(reqPath)) {
      requirements = fs
        .readFileSync(reqPath, "utf-8")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith("#"));
    }

    let installed = [];
    try {
      const result = await execInWorkspace({
        userId: access.ownerId,
        workspaceId,
        workspacePath,
        command: "pip3 list --format=json 2>/dev/null",
        skipAutoPip: true,
      });
      const raw = (result?.output || "").trim();
      const jsonStart = raw.indexOf("[");
      if (jsonStart !== -1) {
        installed = JSON.parse(raw.slice(jsonStart));
      }
    } catch {
      // Container may not be started yet
    }

    res.json({ requirements, installed });
  } catch (err) {
    console.error("GET PYTHON PACKAGES ERROR:", err);
    res.status(500).json({ error: "Failed to load Python packages" });
  }
}

/* ========== DYNAMICALLY INSTALL PYTHON PACKAGES ========== */
export async function installWorkspacePythonPackages(req, res) {
  try {
    const { workspaceId } = req.params;
    const { packages, saveToRequirements = true } = req.body;

    const access = await getAuthorizedWorkspace(workspaceId, req.user.id, {
      requireWrite: true,
    });
    if (!access) {
      return res.status(403).json({ error: "Write access denied" });
    }

    const workspacePath = ensureWorkspace(access.ownerId, workspaceId);
    const result = await installPythonPackages({
      userId: access.ownerId,
      workspaceId,
      workspacePath,
      packages,
      saveToRequirements,
    });

    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json(result);
  } catch (err) {
    console.error("INSTALL PYTHON PACKAGES ERROR:", err);
    res.status(500).json({ error: err.message || "Failed to install Python packages" });
  }
}
