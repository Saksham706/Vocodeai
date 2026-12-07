import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";
import * as fileApi from "../services/fileApi";
import { buildTree, isIgnoredArtifact } from "../utils/buildTree";
import { useAuth } from "../context/AuthContext";
import { getEffectiveSettings } from "../utils/settingsStorage";
import { BACKEND_URL, getWsUrl } from "../config/apiConfig";
import { getMyInvitations } from "../services/collabApi";

const WorkspaceContext = createContext();
const backendUrl = BACKEND_URL;
const safeTerminalId = (id) =>
  "term_" + id.replace(/[^a-zA-Z0-9_-]/g, "_");

export function WorkspaceProvider({ userId, workspaceId, children }) {
  const { accessToken } = useAuth();

  /* ================= FILE STATE ================= */
  const [tree, setTree] = useState(null);
  const [openTabs, setOpenTabs] = useState(() => {
    try {
      const stored = localStorage.getItem(`vocode_tabs_${workspaceId}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const [activeFile, setActiveFile] = useState(() => {
    try {
      const storedTabs = localStorage.getItem(`vocode_tabs_${workspaceId}`);
      const tabs = storedTabs ? JSON.parse(storedTabs) : [];
      if (!Array.isArray(tabs) || tabs.length === 0) return null;
      const storedActive = localStorage.getItem(`vocode_active_${workspaceId}`);
      return storedActive && tabs.includes(storedActive) ? storedActive : tabs[0];
    } catch {
      return null;
    }
  });
  const [fileContents, setFileContents] = useState({});
  const [dirtyFiles, setDirtyFiles] = useState(new Set());
  const [previewUrl, setPreviewUrl] = useState(null);
  const [activeProjectPort, setActiveProjectPort] = useState(null);

  // Real-Time Collaboration & Invitations State
  const [collabPresence, setCollabPresence] = useState([]);
  const [pendingInvitations, setPendingInvitations] = useState([]);
  const [collabUnreadCount, setCollabUnreadCount] = useState(0);
  const collabWsRef = useRef(null);
  const collabListenersRef = useRef(new Set());
  const liveSyncTimersRef = useRef({});
  const activeFileRef = useRef(null);
  useEffect(() => {
    activeFileRef.current = activeFile;
  }, [activeFile]);

  const [createRequest, setCreateRequest] = useState(null);
  const [currentWorkspace, setCurrentWorkspace] = useState(null);
  const [currentProject, setCurrentProject] = useState(workspaceId);
  const [selectedTarget, setSelectedTarget] = useState({ path: "", type: "folder" });

  const isLoadedRef = useRef(false);

  // Synchronize open tabs and active file to localStorage only after load completes
  useEffect(() => {
    if (!workspaceId || !isLoadedRef.current) return;
    try {
      if (openTabs.length > 0) {
        localStorage.setItem(`vocode_tabs_${workspaceId}`, JSON.stringify(openTabs));
      } else {
        localStorage.removeItem(`vocode_tabs_${workspaceId}`);
      }
    } catch { }
  }, [openTabs, workspaceId]);

  useEffect(() => {
    if (!workspaceId || !isLoadedRef.current) return;
    try {
      if (activeFile) {
        localStorage.setItem(`vocode_active_${workspaceId}`, activeFile);
      } else {
        localStorage.removeItem(`vocode_active_${workspaceId}`);
      }
    } catch { }
  }, [activeFile, workspaceId]);

  // Proactively fetch content for activeFile whenever it becomes active and not yet cached
  useEffect(() => {
    if (!activeFile || !workspaceId || !accessToken) return;
    if (fileContentsRef.current[activeFile] !== undefined) return;

    let isMounted = true;
    fileApi
      .readFile(accessToken, workspaceId, activeFile)
      .then((content) => {
        if (!isMounted) return;
        setFileContents((prev) => ({
          ...prev,
          [activeFile]: content || "",
        }));
        fileContentsRef.current[activeFile] = content || "";
      })
      .catch((err) => {
        console.warn("Could not load active file content:", activeFile, err.message);
      });

    return () => {
      isMounted = false;
    };
  }, [activeFile, workspaceId, accessToken]);

  /* ================= TERMINAL & DIAGNOSTICS ================= */
  const [showTerminal, setShowTerminal] = useState(false);
  const [terminals, setTerminals] = useState([]);
  const [activeTerminal, setActiveTerminal] = useState(null);
  const [outputLogs, setOutputLogs] = useState([
    {
      id: 1,
      text: "[Vocodeai Build System] Ready and connected to sandbox.",
      type: "info",
      time: new Date().toLocaleTimeString(),
    },
    {
      id: 2,
      text: "Workspace runtime environment ready.",
      type: "success",
      time: new Date().toLocaleTimeString(),
    },
  ]);
  const [problems, setProblems] = useState([]);

  /* ================= SPLIT EDITOR STATE ================= */
  const [isSplitEditor, setIsSplitEditor] = useState(false);
  const [splitEditorFile, setSplitEditorFile] = useState(null);

  const toggleSplitEditor = async (targetFile = null) => {
    if (isSplitEditor) {
      setIsSplitEditor(false);
      setSplitEditorFile(null);
      return;
    }

    const other = targetFile || openTabs.find((f) => f !== activeFile) || activeFile;
    if (!other) return;

    if (fileContentsRef.current[other] === undefined && accessToken && workspaceId) {
      try {
        const content = await fileApi.readFile(accessToken, workspaceId, other);
        setFileContents((prev) => ({
          ...prev,
          [other]: content || "",
        }));
        fileContentsRef.current[other] = content || "";
      } catch { }
    }

    setSplitEditorFile(other);
    setIsSplitEditor(true);
  };

  const closeSplitEditor = () => {
    setIsSplitEditor(false);
    setSplitEditorFile(null);
  };

  const socketRef = useRef(null);
  const wsReadyRef = useRef(false);
  const pendingCreateRef = useRef(null);
  const pendingRunRef = useRef(null);
  const pendingTerminalIdsRef = useRef(new Set());
  const lastOpenTimeRef = useRef(0);

  /* Parse compiler errors and diagnostics from live terminal output */
  useEffect(() => {
    const handleOutput = (e) => {
      const data = e.detail?.data;
      if (!data || typeof data !== "string") return;

      const errMatch = data.match(
        /(?:([a-zA-Z0-9_\-\.\/]+\.[a-zA-Z0-9]+)):(\d+):(?:\d+:)?\s*(error|fatal error|warning)?:\s*(.+)/i
      );
      if (errMatch) {
        const [, file, line, severity, message] = errMatch;
        const cleanFile = file.replace(/^\/workspace\//, "");
        setProblems((prev) => {
          const exists = prev.some(
            (p) =>
              p.file === cleanFile &&
              p.line === Number(line) &&
              p.message === message.trim()
          );
          if (exists) return prev;
          return [
            ...prev,
            {
              id: Date.now() + Math.random(),
              file: cleanFile,
              line: Number(line),
              col: 1,
              severity: severity?.toLowerCase().includes("warn")
                ? "warning"
                : "error",
              message: message.trim(),
            },
          ];
        });
      }

      if (
        data.includes("undefined reference to `main'") ||
        data.includes("undefined reference to 'main'")
      ) {
        setProblems((prev) => {
          const exists = prev.some((p) =>
            p.message.includes("undefined reference to 'main'")
          );
          if (exists) return prev;
          return [
            ...prev,
            {
              id: Date.now(),
              file: activeFile || "workspace",
              line: 1,
              col: 1,
              severity: "error",
              message:
                "Linker error: undefined reference to 'main'. Ensure an entrypoint int main() is defined.",
            },
          ];
        });
      }
    };

    window.addEventListener("terminal-output", handleOutput);
    return () => window.removeEventListener("terminal-output", handleOutput);
  }, [activeFile]);

  /* ================= AUTOSAVE ================= */
  const SAVE_DELAY = 400; // Snappy 400ms debounce
  const saveTimersRef = useRef({});
  const fileContentsRef = useRef({});

  useEffect(() => {
    fileContentsRef.current = fileContents;
  }, [fileContents]);

  /* ================= WEBSOCKET ================= */
  useEffect(() => {
    if (!workspaceId || !accessToken) return;

    const ws = new WebSocket(
      getWsUrl(`/ws/terminal?token=${encodeURIComponent(accessToken)}`)
    );

    socketRef.current = ws;

    ws.onopen = () => {
      wsReadyRef.current = true;
      if (pendingCreateRef.current) {
        ws.send(JSON.stringify(pendingCreateRef.current));
        pendingCreateRef.current = null;
      }
    };

    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);

        if (msg.type === "output") {
          window.dispatchEvent(
            new CustomEvent("terminal-output", { detail: msg })
          );
        }

        if (msg.type === "buffer") {
          window.dispatchEvent(
            new CustomEvent("terminal-buffer", { detail: msg })
          );
        }

        if (msg.type === "dead") {
          sendWS({
            type: "create",
            terminalId: msg.terminalId,
            workspaceId,
          });
        }

        if (msg.type === "created") {
          pendingTerminalIdsRef.current.delete(msg.terminalId);
          setTerminals((prev) => {
            if (prev.some((t) => t.id === msg.terminalId)) return prev;
            return [
              ...prev,
              {
                id: msg.terminalId,
                title: msg.title || msg.shell || "bash",
                shell: msg.shell || "bash",
                file: msg.file || null,
              },
            ];
          });

          if (msg.setAsActive !== false) {
            setActiveTerminal(msg.terminalId);
          }

          // Run pending command inside new terminal
          if (pendingRunRef.current) {
            const runCmd = pendingRunRef.current;
            pendingRunRef.current = null;
            setTimeout(() => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(
                  JSON.stringify({
                    type: "input",
                    terminalId: msg.terminalId,
                    data: runCmd,
                  })
                );
              }
            }, 200);
          }
        }

        if (msg.type === "closed") {
          pendingTerminalIdsRef.current.delete(msg.terminalId);
          setTerminals((prev) => {
            const remaining = prev.filter((t) => t.id !== msg.terminalId);
            if (remaining.length === 0) {
              setActiveTerminal(null);
              setShowTerminal(false);
            } else if (activeTerminal === msg.terminalId) {
              setActiveTerminal(remaining[remaining.length - 1].id);
            }
            return remaining;
          });
        }
      } catch (err) {
        console.error("WS Parse Error:", err);
      }
    };

    ws.onclose = () => {
      wsReadyRef.current = false;
    };

    return () => {
      ws.close();
    };
  }, [userId, workspaceId, accessToken]);

  const sendWS = (payload) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(payload));
    }
  };

  /* ================= TERMINAL ACTIONS ================= */
  const createTerminal = (
    terminalId,
    shell = "bash",
    setAsActive = true,
    title = null,
    file = null
  ) => {
    if (!terminalId) return;
    if (pendingTerminalIdsRef.current.has(terminalId)) return;
    pendingTerminalIdsRef.current.add(terminalId);

    const validShell = typeof shell === "string" ? shell : "bash";
    const payload = {
      type: "create",
      terminalId,
      workspaceId,
      shell: validShell,
      setAsActive,
      title: title || validShell,
      file: file || null,
    };

    if (!wsReadyRef.current || socketRef.current?.readyState !== WebSocket.OPEN) {
      pendingCreateRef.current = payload;
      return;
    }

    sendWS(payload);
  };

  const openNewTerminal = (shell = "bash") => {
    const now = Date.now();
    // Guard against rapid duplicate triggers within 250ms
    if (now - lastOpenTimeRef.current < 250) {
      return null;
    }
    lastOpenTimeRef.current = now;

    setShowTerminal(true);
    const newId = `term_${now}`;
    createTerminal(newId, shell);
    return newId;
  };

  const killTerminal = (terminalId) => {
    if (!terminalId) return;
    sendWS({ type: "kill", terminalId });
    setTerminals((prev) => {
      const remaining = prev.filter((t) => t.id !== terminalId);
      if (remaining.length === 0) {
        setActiveTerminal(null);
        setShowTerminal(false);
      } else if (activeTerminal === terminalId) {
        setActiveTerminal(remaining[remaining.length - 1].id);
      }
      return remaining;
    });
  };

  const clearTerminal = (terminalId) => {
    if (!terminalId) return;
    sendWS({ type: "clear", terminalId });
    window.dispatchEvent(
      new CustomEvent("terminal-buffer", {
        detail: { terminalId, data: "" },
      })
    );
  };

  const restartTerminal = (terminalId) => {
    if (!terminalId) return;
    sendWS({ type: "restart", terminalId });
  };

  /* ================= LOAD WORKSPACE ================= */
  const loadWorkspace = useCallback(async () => {
    if (!workspaceId || !accessToken) return;

    try {
      let nodes = await fileApi.loadTree(accessToken, workspaceId);
      if (!Array.isArray(nodes)) nodes = [];

      setTree(buildTree(nodes));

      const validFiles = (nodes || [])
        .filter((n) => n.type === "file" && !isIgnoredArtifact(n.path))
        .map((n) => n.path);
      const validSet = new Set(validFiles);

      // Restore previously saved tabs or fallback
      let currentTabs = [];
      try {
        const stored = localStorage.getItem(`vocode_tabs_${workspaceId}`);
        if (stored) currentTabs = JSON.parse(stored);
      } catch { }

      // Keep only valid tabs that exist
      let filteredTabs = Array.isArray(currentTabs)
        ? currentTabs.filter((p) => validSet.has(p))
        : [];

      // Restore active file from localStorage
      let currentActive = null;
      try {
        currentActive = localStorage.getItem(`vocode_active_${workspaceId}`);
      } catch { }

      // Only restore active file if it is actually in the saved open tabs and exists on disk
      if (!currentActive || !filteredTabs.includes(currentActive) || !validSet.has(currentActive)) {
        currentActive = filteredTabs.length > 0 ? filteredTabs[filteredTabs.length - 1] : null;
      }

      setOpenTabs(filteredTabs);
      setActiveFile(currentActive);
      isLoadedRef.current = true;

      try {
        if (filteredTabs.length > 0) {
          localStorage.setItem(`vocode_tabs_${workspaceId}`, JSON.stringify(filteredTabs));
        } else {
          localStorage.removeItem(`vocode_tabs_${workspaceId}`);
        }
        if (currentActive) {
          localStorage.setItem(`vocode_active_${workspaceId}`, currentActive);
        } else {
          localStorage.removeItem(`vocode_active_${workspaceId}`);
        }
      } catch { }

      // Immediately fetch and populate content for active file so Monaco is ready
      if (currentActive) {
        try {
          const content = await fileApi.readFile(
            accessToken,
            workspaceId,
            currentActive
          );
          setFileContents((prev) => ({
            ...prev,
            [currentActive]: content || "",
          }));
          fileContentsRef.current[currentActive] = content || "";
        } catch (readErr) {
          console.warn("Could not load initial active file content:", readErr.message);
        }
      }
    } catch (err) {
      console.error("Failed to load workspace", err);
      setTree({ name: workspaceId, type: "folder", children: [] });
    }
  }, [workspaceId, accessToken]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  /* ================= CREATE REQUEST ================= */
  useEffect(() => {
    if (!createRequest) return;

    const { type, parent, name } = createRequest;
    if (!name) return;

    (async () => {
      if (type === "file") await addFile(parent, name);
      else await addFolder(parent, name);
      setCreateRequest(null);
    })();
  }, [createRequest]);

  /* ================= FILE SYSTEM ================= */
  const addFile = async (parentPath, name) => {
    const path = parentPath ? `${parentPath}/${name}` : name;
    setFileContents((prev) => ({ ...prev, [path]: "" }));
    await fileApi.createFile(accessToken, workspaceId, path);
    await loadWorkspace();
    await openFile(path);
  };

  const addFolder = async (parentPath, name) => {
    const path = parentPath ? `${parentPath}/${name}` : name;
    await fileApi.createFolder(accessToken, workspaceId, path);
    await loadWorkspace();
  };

  const openFile = async (path) => {
    setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
    setActiveFile(path);

    if (fileContentsRef.current[path] !== undefined) return;

    const content = await fileApi.readFile(
      accessToken,
      workspaceId,
      path
    );

    setFileContents((prev) => ({
      ...prev,
      [path]: content || "",
    }));
    fileContentsRef.current[path] = content || "";
  };

  const updateContent = (path, content) => {
    setFileContents((prev) => ({
      ...prev,
      [path]: content,
    }));

    setDirtyFiles((prev) => {
      const s = new Set(prev);
      s.add(path);
      return s;
    });

    clearTimeout(saveTimersRef.current[path]);
    clearTimeout(liveSyncTimersRef.current[path]);

    liveSyncTimersRef.current[path] = setTimeout(() => {
      if (collabWsRef.current?.readyState === WebSocket.OPEN) {
        collabWsRef.current.send(
          JSON.stringify({
            type: "file:live-change",
            path,
            content,
          })
        );
      }
    }, 150);

    const filesSettings = getEffectiveSettings()?.files;
    if (filesSettings?.autoSave === "off") {
      return;
    }

    const delay = Number(filesSettings?.autoSaveDelayMs) || SAVE_DELAY;

    saveTimersRef.current[path] = setTimeout(async () => {
      try {
        await fileApi.saveFile(
          accessToken,
          workspaceId,
          path,
          content
        );

        setDirtyFiles((prev) => {
          const s = new Set(prev);
          s.delete(path);
          return s;
        });
      } catch (e) {
        console.error("Save failed", e);
      }
    }, delay);
  };

  const applyFileChange = async (filePath, content) => {
    const cleanPath = (filePath || "").replace(/^[\\\/]+/, "");
    if (!cleanPath) return;

    setFileContents((prev) => ({
      ...prev,
      [cleanPath]: content || "",
    }));
    fileContentsRef.current[cleanPath] = content || "";

    setOpenTabs((prev) => (prev.includes(cleanPath) ? prev : [...prev, cleanPath]));
    setActiveFile(cleanPath);

    await loadWorkspace();
  };

  const closeTab = (path) => {
    setOpenTabs((prev) => prev.filter((t) => t !== path));

    setFileContents((prev) => {
      const copy = { ...prev };
      delete copy[path];
      return copy;
    });

    if (splitEditorFile === path) {
      setSplitEditorFile(null);
      setIsSplitEditor(false);
    }

    if (activeFile === path) {
      const remaining = openTabs.filter((t) => t !== path);
      const nextActive = remaining.length > 0 ? remaining[remaining.length - 1] : null;
      setActiveFile(nextActive);
      if (nextActive && fileContentsRef.current[nextActive] === undefined) {
        openFile(nextActive);
      }
    }
  };

  const renameNode = async (oldPath, newName) => {
    const parts = oldPath.split("/");
    const newPath = parts
      .slice(0, -1)
      .concat(newName)
      .join("/");

    try {
      await fileApi.renameNode(
        accessToken,
        workspaceId,
        oldPath,
        newPath
      );

      // Preserve open tabs and activeFile with the renamed path
      setOpenTabs((prev) =>
        prev.map((t) => {
          if (t === oldPath) return newPath;
          if (t.startsWith(oldPath + "/")) return newPath + t.slice(oldPath.length);
          return t;
        })
      );

      setActiveFile((prev) => {
        if (prev === oldPath) return newPath;
        if (prev && prev.startsWith(oldPath + "/")) return newPath + prev.slice(oldPath.length);
        return prev;
      });

      setFileContents((prev) => {
        const copy = { ...prev };
        if (copy[oldPath] !== undefined) {
          copy[newPath] = copy[oldPath];
          delete copy[oldPath];
        }
        return copy;
      });

      if (fileContentsRef.current[oldPath] !== undefined) {
        fileContentsRef.current[newPath] = fileContentsRef.current[oldPath];
        delete fileContentsRef.current[oldPath];
      }
    } catch (err) {
      console.error("Rename failed", err);
    }

    await loadWorkspace();
  };

  const deleteNode = async (path) => {
    // 1. Optimistic immediate tree update
    setTree((prevTree) => {
      if (!prevTree) return prevTree;
      const removePath = (node) => {
        if (!node) return null;
        if (node.path === path || node.path?.startsWith(path + "/")) {
          return null;
        }
        if (Array.isArray(node.children)) {
          return {
            ...node,
            children: node.children.map(removePath).filter(Boolean),
          };
        }
        return node;
      };

      if (Array.isArray(prevTree)) {
        return prevTree.map(removePath).filter(Boolean);
      }
      return removePath(prevTree);
    });

    // 2. Instantly close open tabs and clear editor cache for deleted nodes
    setOpenTabs((prev) => prev.filter((t) => !t.startsWith(path)));

    setFileContents((prev) => {
      const updated = { ...prev };
      Object.keys(updated).forEach((key) => {
        if (key.startsWith(path)) delete updated[key];
      });
      return updated;
    });

    setDirtyFiles((prev) => {
      const newSet = new Set(prev);
      [...newSet].forEach((file) => {
        if (file.startsWith(path)) newSet.delete(file);
      });
      return newSet;
    });

    setActiveFile((prev) =>
      prev && prev.startsWith(path) ? null : prev
    );

    // 3. Perform backend deletion asynchronously
    try {
      await fileApi.deleteNode(accessToken, workspaceId, path);
    } catch (err) {
      console.error("Delete failed on server:", err);
    } finally {
      // Re-sync workspace tree in background to ensure total parity
      loadWorkspace().catch(() => {});
    }
  };

  /* ================= RUN FILE ================= */
  const runCode = async (targetFile = null, explicitCommand = null) => {
    let fileToRun =
      targetFile ||
      activeFile ||
      (openTabs && openTabs.length > 0 ? openTabs[0] : null);
    let command = explicitCommand ? explicitCommand.trim() : "";

    // If explicitCommand was provided without targetFile, try to extract filename from command
    if (!fileToRun && command) {
      const match = command.match(
        /([a-zA-Z0-9_\-./\\]+\.(cpp|cc|c|java|py|js|ts|jsx|tsx|html|sh))/i
      );
      if (match) fileToRun = match[1];
    }

    if (!fileToRun && !command) return;

    setPreviewUrl(null);
    setShowTerminal(true);

    if (fileToRun) {
      // If target file is not currently active, open it
      if (activeFile !== fileToRun) {
        try {
          await openFile(fileToRun);
        } catch (err) {
          console.warn("Could not open file to run:", err);
        }
      }

      // Save immediately before running
      try {
        await fileApi.saveFile(
          accessToken,
          workspaceId,
          fileToRun,
          fileContentsRef.current[fileToRun] || ""
        );
      } catch (err) {
        console.warn("Could not save file before run:", err);
      }
    }

    // Determine shell execution command if not explicitly supplied
    if (!command && fileToRun) {
      if (fileToRun.endsWith(".py")) {
        command = `python3 "${fileToRun}"`;
      } else if (fileToRun.endsWith(".js") || fileToRun.endsWith(".mjs")) {
        command = `node "${fileToRun}"`;
      } else if (fileToRun.endsWith(".cpp") || fileToRun.endsWith(".cc")) {
        command = `g++ "${fileToRun}" -o a.out && ./a.out`;
      } else if (fileToRun.endsWith(".c")) {
        command = `gcc "${fileToRun}" -o a.out && ./a.out`;
      } else if (fileToRun.endsWith(".java")) {
        const parts = fileToRun.split("/");
        const cls = parts.pop().replace(".java", "");
        const dir = parts.join("/");
        const content = fileContentsRef.current[fileToRun] || "";

        // Check for Java package statement
        const pkgMatch = content.match(/^\s*package\s+([a-zA-Z0-9_.]+)\s*;/m);
        if (pkgMatch) {
          const pkg = pkgMatch[1];
          const pkgPath = pkg.replace(/\./g, "/");
          let cpRoot = ".";
          if (dir.endsWith(pkgPath)) {
            cpRoot = dir.slice(0, -pkgPath.length).replace(/\/$/, "") || ".";
          }
          command = `javac "${fileToRun}" && java -cp "${cpRoot}" ${pkg}.${cls}`;
        } else {
          const cp = dir || ".";
          command = `javac "${fileToRun}" && java -cp "${cp}" ${cls}`;
        }
      } else {
        command = `cat "${fileToRun}"`;
      }
    }

    if (!command) return;

    const baseName = fileToRun ? fileToRun.split("/").pop() : "terminal";

    setOutputLogs((prev) => [
      ...prev,
      {
        id: Date.now(),
        text: `[Run] Executing ${fileToRun || "command"}: ${command}`,
        type: "info",
        time: new Date().toLocaleTimeString(),
      },
    ]);

    // Clear old errors for this file
    if (fileToRun) {
      setProblems((prev) => prev.filter((p) => p.file !== fileToRun));
    }

    const commandWithNewline = command.replace(/[\r\n]+$/, "") + "\r";

    // 1. If any terminal already exists, reuse it and run the command in it (ensuring only 1 terminal is open)
    const targetTerm =
      (fileToRun ? terminals.find((t) => t.file === fileToRun) : null) ||
      (activeTerminal ? terminals.find((t) => t.id === activeTerminal) : null) ||
      terminals[0];

    if (targetTerm) {
      setActiveTerminal(targetTerm.id);
      // Update terminal tab label and file metadata
      if (fileToRun) {
        setTerminals((prev) =>
          prev.map((t) =>
            t.id === targetTerm.id
              ? { ...t, title: baseName, file: fileToRun }
              : t
          )
        );
      }
      setTimeout(() => {
        sendWS({ type: "input", terminalId: targetTerm.id, data: commandWithNewline });
      }, 100);
      return;
    }

    // 2. If NO terminal exists, spawn exactly ONE terminal to execute the command
    const newId = `term_${Date.now()}`;
    pendingRunRef.current = commandWithNewline;
    createTerminal(newId, "bash", true, baseName, fileToRun);
  };

  /* ================= RUN PROJECT ================= */
  const runProject = async () => {
    setShowTerminal(true);

    try {
      const res = await fetch(`${backendUrl}/api/run`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ workspaceId }),
      });

      const data = await res.json();

      if (data.command) {
        if (data.port) {
          setActiveProjectPort(data.port);
        }
        const cmdString = data.command + "\n";
        const targetTerm =
          terminals.find((t) => t.id === `project_${workspaceId}`) ||
          (activeTerminal ? terminals.find((t) => t.id === activeTerminal) : null) ||
          terminals[0];

        if (targetTerm) {
          setActiveTerminal(targetTerm.id);
          setTerminals((prev) =>
            prev.map((t) =>
              t.id === targetTerm.id
                ? { ...t, title: `${data.type || "project"}:${data.port || ""}` }
                : t
            )
          );
          sendWS({ type: "input", terminalId: targetTerm.id, data: cmdString });
        } else {
          const terminalId = `term_${Date.now()}`;
          pendingRunRef.current = cmdString;
          createTerminal(terminalId, "bash", true, `${data.type || "project"}:${data.port || ""}`);
        }
      } else if (data.error) {
        console.warn("Run project error:", data.error);
        if (terminalMapRef.current[activeTerminal]) {
          terminalMapRef.current[activeTerminal].write(`\r\n\x1b[31m[ERROR]: ${data.error}\x1b[0m\r\n`);
        }
      }
    } catch (err) {
      console.error("Run project failed:", err);
    }
  };

  /* ================= PREVIEW ================= */
  const refreshPreview = async (openInNewTab = true, targetFile = activeFile) => {
    const fileToPreview = targetFile || activeFile;
    const isHtmlFile = (f) =>
      typeof f === "string" &&
      (f.toLowerCase().endsWith(".html") || f.toLowerCase().endsWith(".htm"));

    const fallbackHtmlFile = !isHtmlFile(fileToPreview) && !activeProjectPort
      ? files.find((f) => f.toLowerCase() === "index.html") ||
        files.find((f) => isHtmlFile(f))
      : null;

    const htmlTarget = isHtmlFile(fileToPreview) ? fileToPreview : fallbackHtmlFile;

    if (htmlTarget) {
      const contentToSave = fileContentsRef.current[htmlTarget];
      if (typeof contentToSave === "string") {
        try {
          await fileApi.saveFile(
            accessToken,
            workspaceId,
            htmlTarget,
            contentToSave
          );
        } catch (saveErr) {
          console.warn("Could not save before preview:", saveErr);
        }
      }

      const uId = String(userId || "user");
      const wId = String(workspaceId || "ws");
      const url = `${backendUrl}/preview/${uId}/${wId}/${htmlTarget}`;

      if (openInNewTab) {
        window.open(url, "_blank");
      } else {
        setPreviewUrl(url);
      }

      return url;
    }

    // Server-based project preview (Flask, Spring Boot, Angular, Flutter, MERN, FastAPI, etc.)
    if (activeProjectPort) {
      const url = `${backendUrl}/proxy/${activeProjectPort}/`;

      if (openInNewTab) {
        window.open(url, "_blank");
      } else {
        setPreviewUrl(url);
      }

      return url;
    }

    return null;
  };

  useEffect(() => {
    if (!activeFile?.endsWith(".html") && !activeFile?.endsWith(".htm") && !activeProjectPort) {
      setPreviewUrl(null);
    }
  }, [activeFile, activeProjectPort]);

  /* ================= REAL-TIME COLLABORATION WS & INVITATIONS ================= */
  const refreshInvitations = useCallback(async () => {
    if (!accessToken) return;
    try {
      const data = await getMyInvitations();
      setPendingInvitations(data.invitations || []);
    } catch {}
  }, [accessToken]);

  useEffect(() => {
    refreshInvitations();
  }, [refreshInvitations]);

  useEffect(() => {
    if (!workspaceId || !accessToken) return;

    let mounted = true;
    let reconnectTimer = null;

    const connectCollab = () => {
      if (!mounted) return;
      const ws = new WebSocket(
        getWsUrl(
          `/ws/collab?token=${encodeURIComponent(accessToken)}&workspaceId=${encodeURIComponent(
            workspaceId
          )}`
        )
      );
      collabWsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: "presence:update",
            activeFile: activeFileRef.current || null,
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (!payload || !mounted) return;

          if (payload.type === "presence") {
            setCollabPresence(payload.users || []);
          } else if (payload.type === "file:live-change" && payload.path) {
            setFileContents((prev) => ({
              ...prev,
              [payload.path]: payload.content ?? "",
            }));
            fileContentsRef.current[payload.path] = payload.content ?? "";
          } else if (payload.type === "file:tree-changed") {
            loadWorkspace();
          } else if (payload.type === "invitations:updated") {
            refreshInvitations();
          } else if (payload.type === "chat:message") {
            setCollabUnreadCount((c) => c + 1);
          }

          for (const listener of collabListenersRef.current) {
            try {
              listener(payload);
            } catch {}
          }
        } catch {}
      };

      ws.onclose = () => {
        if (mounted) {
          reconnectTimer = setTimeout(connectCollab, 3000);
        }
      };
    };

    connectCollab();

    return () => {
      mounted = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (collabWsRef.current) {
        collabWsRef.current.close();
        collabWsRef.current = null;
      }
    };
  }, [workspaceId, accessToken, loadWorkspace, refreshInvitations]);

  useEffect(() => {
    if (collabWsRef.current?.readyState === WebSocket.OPEN) {
      collabWsRef.current.send(
        JSON.stringify({
          type: "presence:update",
          activeFile: activeFile || null,
        })
      );
    }
  }, [activeFile]);

  const sendCollabWs = useCallback((payload) => {
    if (collabWsRef.current?.readyState === WebSocket.OPEN) {
      collabWsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const subscribeCollabEvents = useCallback((fn) => {
    collabListenersRef.current.add(fn);
    return () => {
      collabListenersRef.current.delete(fn);
    };
  }, []);

  /* ================= CONTEXT ================= */
  return (
    <WorkspaceContext.Provider
      value={{
        workspaceId,
        tree,
        openTabs,
        activeFile,
        fileContents,
        previewUrl,
        terminals,
        activeTerminal,
        setActiveTerminal,
        createTerminal,
        killTerminal,
        clearTerminal,
        restartTerminal,
        socketRef,
        addFile,
        addFolder,
        openFile,
        updateContent,
        renameNode,
        deleteNode,
        closeTab,
        runCode,
        runProject,
        dirtyFiles,
        createRequest,
        setCreateRequest,
        currentProject,
        setCurrentProject,
        openNewTerminal,
        showTerminal,
        setShowTerminal,
        currentWorkspace,
        setCurrentWorkspace,
        selectedTarget,
        setSelectedTarget,
        refreshPreview,
        applyFileChange,
        loadWorkspace,
        problems,
        setProblems,
        outputLogs,
        setOutputLogs,
        activeProjectPort,
        setActiveProjectPort,
        isSplitEditor,
        setIsSplitEditor,
        splitEditorFile,
        setSplitEditorFile,
        toggleSplitEditor,
        closeSplitEditor,
        collabPresence,
        pendingInvitations,
        refreshInvitations,
        collabUnreadCount,
        setCollabUnreadCount,
        sendCollabWs,
        subscribeCollabEvents,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export const useWorkspace = () => useContext(WorkspaceContext);
