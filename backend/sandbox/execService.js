import { getOrCreateContainer } from "./containerManager.js";
import { touchContainer } from "./containerRegistry.js";
import { hydrateWorkspace } from "../services/hydrateWorkspace.js";
import {
  extractMissingModulesFromOutput,
  installPythonPackages,
} from "../services/pythonPackageService.js";
import { PassThrough } from "stream";
import { exec as localExec } from "child_process";

function stripAnsi(str) {
  return String(str || "")
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "")
    .replace(/\x1b\][^\x07]*(?:\x07|\x1b\\)/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
}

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
      Tty: false,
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
      let stdout = "";
      let stderr = "";
      const stdoutStream = new PassThrough();
      const stderrStream = new PassThrough();

      stdoutStream.on("data", (chunk) => {
        stdout += chunk.toString("utf-8");
      });
      stderrStream.on("data", (chunk) => {
        stderr += chunk.toString("utf-8");
      });

      container.modem.demuxStream(stream, stdoutStream, stderrStream);

      stream.on("end", async () => {
        stdoutStream.end();
        stderrStream.end();
        const combined = stripAnsi(stdout + (stderr ? (stdout ? "\n" : "") + stderr : ""));
        const trimmed = combined.trim();

        let exitCode = 0;
        try {
          const info = await execInstance.inspect();
          if (typeof info?.ExitCode === "number") {
            exitCode = info.ExitCode;
          }
        } catch {}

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
                const prefix = `[Vocodeai] Auto-installed missing Python package(s): ${missingPkgs.join(", ")} (saved to requirements.txt)\n`;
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
          success: exitCode === 0,
          exitCode,
          output: trimmed,
        });
      });

      stream.on("error", (err) => {
        const combined = stripAnsi(stdout + (stderr ? (stdout ? "\n" : "") + stderr : "")).trim();
        resolve({
          success: false,
          output: combined,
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
