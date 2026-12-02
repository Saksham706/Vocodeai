import { getOrCreateContainer } from "./containerManager.js";
import { touchContainer } from "./containerRegistry.js";
import { hydrateWorkspace } from "../services/hydrateWorkspace.js";
import {
  extractMissingModulesFromOutput,
  installPythonPackages,
} from "../services/pythonPackageService.js";
import { exec as localExec } from "child_process";

function getContainerKey(userId, workspaceId) {
  return `${userId}-${workspaceId}`;
}

export async function execInWorkspace({
  userId,
  workspaceId,
  workspacePath,
  command,
  detach = false,
  skipAutoPip = false,
}) {
  try {
    /* ========================================= */
    /* HYDRATE WORKSPACE FROM MONGODB            */
    /* ========================================= */
    if (userId && workspaceId) {
      await hydrateWorkspace(userId, workspaceId);
    }

    /* ========================================= */
    /* CONTAINER                                */
    /* ========================================= */
    const key = getContainerKey(userId, workspaceId);

    const container = await getOrCreateContainer({
      workspaceKey: key,
      workspacePath,
    });

    touchContainer(key);

    /* ========================================= */
    /* EXEC                                      */
    /* ========================================= */
    const execInstance = await container.exec({
      Cmd: ["bash", "-lc", command],
      AttachStdout: true,
      AttachStderr: true,
      Tty: true,
      WorkingDir: "/workspace",
    });

    /* ========================================= */
    /* DETACHED MODE                             */
    /* ========================================= */
    if (detach) {
      await execInstance.start({
        hijack: true,
        stdin: false,
      });

      return {
        success: true,
        started: true,
      };
    }

    /* ========================================= */
    /* NORMAL EXECUTION                          */
    /* ========================================= */
    const stream = await execInstance.start({
      hijack: true,
      stdin: false,
    });

    return new Promise((resolve) => {
      let output = "";

      stream.on("data", (chunk) => {
        output += chunk.toString("utf-8");
      });

      stream.on("end", async () => {
        const trimmed = output.trim();
        if (!skipAutoPip) {
          const missingPkgs = extractMissingModulesFromOutput(trimmed);
          if (missingPkgs.length > 0) {
            try {
              const installRes = await installPythonPackages({
                userId,
                workspaceId,
                workspacePath,
                packages: missingPkgs,
                saveToRequirements: true,
              });
              if (installRes.success) {
                const retryRes = await execInWorkspace({
                  userId,
                  workspaceId,
                  workspacePath,
                  command,
                  detach: false,
                  skipAutoPip: true,
                });
                const prefix = `[VocodeAI] Auto-installed missing Python package(s): ${missingPkgs.join(", ")} (saved to requirements.txt)\n`;
                return resolve({
                  ...retryRes,
                  output: prefix + (retryRes.output || ""),
                });
              }
            } catch (autoErr) {
              console.warn("Auto-pip install failed:", autoErr.message);
            }
          }
        }
        resolve({
          success: true,
          output: trimmed,
        });
      });

      stream.on("error", (err) => {
        resolve({
          success: false,
          output,
          error: err.message,
        });
      });
    });
  } catch (err) {
    console.warn("Docker exec unavailable, attempting local workspace exec fallback:", err.message);

    // Fallback: execute directly in the hydrated workspace directory
    if (workspacePath) {
      return new Promise((resolve) => {
        localExec(
          command,
          {
            cwd: workspacePath,
            env: { ...process.env, TERM: "xterm-256color" },
            timeout: 30000,
            maxBuffer: 10 * 1024 * 1024,
          },
          (error, stdout, stderr) => {
            const combined = (stdout || "") + (stderr ? "\n" + stderr : "");
            if (error && !stdout && !stderr) {
              return resolve({
                success: false,
                output: "",
                error: error.message,
              });
            }
            resolve({
              success: !error,
              output: combined.trim(),
              error: error ? error.message : null,
            });
          }
        );
      });
    }

    return {
      success: false,
      output: "",
      error: err.message,
    };
  }
}
