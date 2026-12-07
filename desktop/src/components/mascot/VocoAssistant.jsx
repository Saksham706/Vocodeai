import React, { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Mic,
  MicOff,
  X,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  Terminal,
  FolderPlus,
  FilePlus,
  Play,
  LayoutDashboard,
  SunMoon,
  FolderOpen,
} from "lucide-react";
import VocoSiriOrb from "./VocoSiriOrb";
import { playVocaSound, speakVocaText, stopVocaSpeech } from "./vocaSounds";
import { askVoiceAI } from "../../services/aiApi";
import { useAuth } from "../../context/AuthContext";
import "../../styles/VocoAssistant.css";

// Voice command patterns for VocodeAI
const COMMAND_PATTERNS = [
  // 0. Runtime / Version Change (e.g. "install node 17", "install the node 17 version", "change python to 3.11", "switch java to 21")
  {
    type: "change-runtime",
    regex: /(?:install|switch|change|set|use|update|upgrade|downgrade)\s+(?:the\s+)?(node(?:\.?js)?|python3?|java|jdk|go(?:lang)?)\s+(?:version\s+)?(?:to\s+)?v?([0-9]+(?:\.[0-9]+)*)(?:\s+version)?/i,
    feedback: (match) => {
      const tool = (match?.[1] || "runtime").replace(/\.?js$/i, "");
      const ver = match?.[2] || "";
      return `Installing ${tool} ${ver} in your project...`;
    },
    extractPayload: (match) => ({
      tool: (match?.[1] || "").toLowerCase(),
      version: (match?.[2] || "").trim(),
    }),
  },
  // 1. Code Execution & Run Project
  {
    type: "run-project",
    regex: /^(?:(?:hey|hi|ok)\s+(?:voco|voko)[,.]?\s*)?(?:run|start|launch)\s+(?:the\s+|this\s+)?(?:project|app|application|server)$/i,
    feedback: "Running project.",
  },
  {
    type: "run-code",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:run|execute|compile|start|test)(?:\s+(?:(?:the|this|my|current|active|opened|open|currently\s+opened)\s+)*(?:file|code|program|script)?|\s+["']?([a-zA-Z0-9_\-./]+\.[a-zA-Z0-9]+)["']?|\s+file(?:\s+(?:named|called))?\s+["']?([a-zA-Z0-9_\-./]+)["']?)?(?:\s+(?:in|inside|on)(?:\s+the)?\s+(?:integrated\s+|cloud\s+)?(?:terminal|console|sandbox))?$/i,
    feedback: (match) => {
      const target = (match?.[1] || match?.[2] || "").replace(/["']/g, "").trim();
      return target ? `Running ${target}.` : "Running current file.";
    },
    extractPayload: (match) => ({
      target: (match?.[1] || match?.[2] || "").replace(/["']/g, "").trim(),
      name: (match?.[1] || match?.[2] || "").replace(/["']/g, "").trim(),
    }),
  },
  // 2. Folder Commands (Delete / Open / Create)
  {
    type: "delete-folder",
    regex: /(?:delete|remove|destroy|trash)\s+(?:the\s+)?(?:folder\s+(?:called\s+|named\s+)?["']?([a-zA-Z0-9_\-./]+)["']?|["']?([a-zA-Z0-9_\-./]+)["']?\s+folder)/i,
    feedback: (match) => {
      const name = (match?.[1] || match?.[2] || "folder").replace(/["']/g, "").trim();
      return `Deleted folder ${name}.`;
    },
    extractPayload: (match) => {
      const name = (match?.[1] || match?.[2] || "").replace(/["']/g, "").trim();
      return { name, path: name };
    },
  },
  {
    type: "open-folder",
    regex: /(?:open|expand|show|view|navigate to|go to)(?:\s+the)?\s+(?:folder\s+(?:called\s+|named\s+)?["']?([a-zA-Z0-9_\-./]+)["']?|["']?([a-zA-Z0-9_\-./]+)["']?\s+folder|["']?([a-zA-Z0-9_\-./]+)["']?\s+(?:in|inside)(?:\s+the)?\s+workspace)(?:\s+(?:in|inside)(?:\s+the)?\s+workspace)?/i,
    feedback: (match) => {
      const name = (match?.[1] || match?.[2] || match?.[3] || "folder").replace(/["']/g, "").trim();
      return `Opening ${name} folder.`;
    },
    extractPayload: (match) => ({
      name: (match?.[1] || match?.[2] || match?.[3] || "").replace(/["']/g, "").trim(),
    }),
  },
  // 3. Terminal Commands
  {
    type: "new-terminal",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:new|create|add|open\s+a\s+new)\s+terminal$/i,
    feedback: "Opening new terminal.",
  },
  {
    type: "clear-terminal",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?clear\s+(?:the\s+)?terminal$/i,
    feedback: "Cleared terminal.",
  },
  {
    type: "maximize-terminal",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:maximize|expand|fullscreen)\s+(?:the\s+)?terminal$/i,
    feedback: "Maximized terminal.",
  },
  {
    type: "restore-terminal",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:restore|unmaximize|shrink)\s+(?:the\s+)?terminal$/i,
    feedback: "Restored terminal.",
  },
  {
    type: "open-terminal",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:open|show|start|launch|toggle|view)\s+(?:the\s+)?(?:integrated\s+|cloud\s+)?terminal$/i,
    feedback: "Opening terminal.",
  },
  {
    type: "close-terminal",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:close|hide|exit|minimize)\s+(?:the\s+)?(?:integrated\s+|cloud\s+)?terminal$/i,
    feedback: "Closed terminal.",
  },
  // 3a. IDE Panels & Views (Open / Close)
  {
    type: "open-preview",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:open|show|launch|view)\s+(?:the\s+)?(?:live\s+)?preview$/i,
    feedback: "Opening live preview.",
  },
  {
    type: "close-preview",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:close|hide|exit)\s+(?:the\s+)?(?:live\s+)?preview$/i,
    feedback: "Closed preview.",
  },
  {
    type: "open-ai",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:open|show|launch)\s+(?:the\s+)?(?:ai|ai\s+assistant|ai\s+chat|copilot)$/i,
    feedback: "Opening AI assistant.",
  },
  {
    type: "close-ai",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:close|hide|exit)\s+(?:the\s+)?(?:ai|ai\s+assistant|ai\s+chat|copilot)$/i,
    feedback: "Closed AI assistant.",
  },
  {
    type: "open-settings",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:open|show|view)\s+(?:the\s+)?(?:settings|preferences)$/i,
    feedback: "Opening settings.",
  },
  {
    type: "close-settings",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:close|hide|exit)\s+(?:the\s+)?(?:settings|preferences)$/i,
    feedback: "Closed settings.",
  },
  {
    type: "open-explorer",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:open|show)\s+(?:the\s+)?(?:explorer|sidebar|file\s+explorer|file\s+tree|files)$/i,
    feedback: "Opening explorer.",
  },
  {
    type: "close-explorer",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:close|hide)\s+(?:the\s+)?(?:explorer|sidebar|file\s+explorer|file\s+tree)$/i,
    feedback: "Closed explorer.",
  },
  {
    type: "open-output",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:open|show)\s+(?:the\s+)?output(?:\s+panel|\s+tab)?$/i,
    feedback: "Opening output panel.",
  },
  {
    type: "open-problems",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:open|show)\s+(?:the\s+)?problems(?:\s+panel|\s+tab)?$/i,
    feedback: "Opening problems panel.",
  },
  {
    type: "open-command-palette",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:open|show)\s+(?:the\s+)?command\s+palette$/i,
    feedback: "Opening command palette.",
  },
  {
    type: "close-command-palette",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:close|hide)\s+(?:the\s+)?command\s+palette$/i,
    feedback: "Closed command palette.",
  },
  {
    type: "split-editor",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?(?:split\s+editor|open\s+split\s+view)$/i,
    feedback: "Toggling split editor.",
  },
  {
    type: "close-split-editor",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?close\s+split(?:\s+editor)?$/i,
    feedback: "Closed split editor.",
  },
  {
    type: "close-all-tabs",
    regex: /^(?:(?:hey|hi|ok)\s+voco[,.]?\s*)?close\s+all\s+(?:files|tabs)$/i,
    feedback: "Closed all tabs.",
  },
  // 3b. Page & Sidebar Route Navigation (Placed BEFORE open-file so routes never collide with filenames)
  {
    type: "open-workspace",
    regex: /^(?:(?:hey|hi|ok)?\s*(?:voco|voko|boco|vocode)[,.]?\s*)?(?:go\s+back\s+to|back\s+to|go\s+to|open|show|navigate\s+to|switch\s+to|take\s+me\s+to)?\s*(?:the\s+|my\s+)?workspace(?:\s+page)?$/i,
    feedback: "Opening your workspace.",
  },
  {
    type: "open-home",
    regex: /^(?:(?:hey|hi|ok)?\s*(?:voco|voko|boco|vocode)[,.]?\s*)?(?:go to|open|show|navigate to|switch to|take me to|visit)?\s*(?:the\s+)?(?:home|landing)(?:\s+page)?$/i,
    feedback: "Opening home page.",
  },
  {
    type: "open-login",
    regex: /^(?:(?:hey|hi|ok)?\s*(?:voco|voko|boco|vocode)[,.]?\s*)?(?:go to|open|show|navigate to|switch to|take me to)?\s*(?:the\s+)?(?:login|log in|sign in)(?:\s+page)?$/i,
    feedback: "Opening sign in page.",
  },
  {
    type: "open-signup",
    regex: /^(?:(?:hey|hi|ok)?\s*(?:voco|voko|boco|vocode)[,.]?\s*)?(?:go to|open|show|navigate to|switch to|take me to)?\s*(?:the\s+)?(?:signup|sign up|register|create account)(?:\s+page)?$/i,
    feedback: "Opening sign up page.",
  },
  {
    type: "open-forgot",
    regex: /^(?:(?:hey|hi|ok)?\s*(?:voco|voko|boco|vocode)[,.]?\s*)?(?:go to|open|show|navigate to|switch to)?\s*(?:the\s+)?(?:forgot password|reset password)(?:\s+page)?$/i,
    feedback: "Opening password recovery.",
  },
  {
    type: "open-docs",
    regex: /^(?:(?:hey|hi|ok)?\s*(?:voco|voko|boco|vocode)[,.]?\s*)?(?:go to|open|show|read|navigate to|switch to|view)?\s*(?:the\s+)?(?:documentation|docs|guide|help docs)(?:\s+page)?$/i,
    feedback: "Opening documentation.",
  },
  {
    type: "open-dashboard",
    regex: /^(?:(?:hey|hi|ok)?\s*(?:voco|voko|boco|vocode)[,.]?\s*)?(?:go to|open|show|navigate to|switch to|back to|view)?\s*(?:the\s+|my\s+)?(?:dashboard|workspaces page|my workspaces|workspaces)(?:\s+tab|\s+page)?$/i,
    feedback: "Opening dashboard.",
  },
  {
    type: "dashboard-tab",
    regex: /^(?:(?:hey|hi|ok)?\s*(?:voco|voko|boco|vocode)[,.]?\s*)?(?:go to|open|show|navigate to|switch to|view)?\s*(?:the\s+)?(?:(templates|starter templates)|(recycle bin|trash|deleted files|bin)|(account settings|profile|my account))(?:\s+tab|\s+page)?$/i,
    feedback: (match) => {
      if (match?.[1]) return "Opening templates.";
      if (match?.[2]) return "Opening recycle bin.";
      return "Opening account settings.";
    },
    extractPayload: (match) => ({
      tab: match?.[1] ? "templates" : match?.[2] ? "recycle-bin" : "settings",
    }),
  },
  {
    type: "workspace-tab",
    regex: /^(?:(?:hey|hi|ok)?\s*(?:voco|voko|boco|vocode)[,.]?\s*)?(?:go to|open|show|navigate to|switch to|view|toggle)?\s*(?:the\s+)?(?:(explorer|file explorer|file tree|files)|(search|global search|search files)|(git|source control|repository)|(debug|run and debug|run debug)|(extensions|marketplace|plugins)|(ai chat|ai assistant|assistant|chat panel))(?:\s+tab|\s+panel|\s+sidebar)?$/i,
    feedback: (match) => {
      if (match?.[1]) return "Opening explorer.";
      if (match?.[2]) return "Opening search.";
      if (match?.[3]) return "Opening source control.";
      if (match?.[4]) return "Opening run and debug.";
      if (match?.[5]) return "Opening extensions.";
      return "Opening AI assistant.";
    },
    extractPayload: (match) => ({
      tab: match?.[1]
        ? "explorer"
        : match?.[2]
        ? "search"
        : match?.[3]
        ? "git"
        : match?.[4]
        ? "run"
        : match?.[5]
        ? "extensions"
        : "ai",
    }),
  },
  // 4. Open File
  {
    type: "open-file",
    regex: /^(?:(?:hey|hi|ok)?\s*voco[,.]?\s*)?(?:open|show|view|edit|display)\s+(?:the\s+)?(?:file(?:\s+(?:named|called))?\s+["']?([a-zA-Z0-9_\-./]+)["']?|["']?([a-zA-Z0-9_\-./]+)["']?\s+file|["']?([a-zA-Z0-9_\-./]+\.[a-zA-Z0-9]+)["']?|["']?([a-zA-Z0-9_\-./]+)["']?)$/i,
    feedback: (match) => {
      const name = (match?.[1] || match?.[2] || match?.[3] || match?.[4] || "file").replace(/["']/g, "").trim();
      return `Opening ${name}.`;
    },
    extractPayload: (match) => ({
      name: (match?.[1] || match?.[2] || match?.[3] || match?.[4] || "").replace(/["']/g, "").trim(),
      target: (match?.[1] || match?.[2] || match?.[3] || match?.[4] || "").replace(/["']/g, "").trim(),
    }),
  },
  // 5. Close File / Tab
  {
    type: "close-file",
    regex: /^(?:(?:hey|hi|ok)?\s*voco[,.]?\s*)?(?:(?:close|exit|hide)\s+(?:the\s+)?(?:current\s+|active\s+|opened\s+|open\s+|this\s+)?(?:file|tab)(?:\s+(?:named|called)?\s*["']?([a-zA-Z0-9_\-./]+)["']?)?|(?:close|exit)\s+["']?([a-zA-Z0-9_\-./]+\.[a-zA-Z0-9]+)["']?)$/i,
    feedback: (match) => {
      const name = (match?.[1] || match?.[2] || "").replace(/["']/g, "").trim();
      return name ? `Closed ${name}.` : "Closed active file.";
    },
    extractPayload: (match) => ({
      name: (match?.[1] || match?.[2] || "").replace(/["']/g, "").trim(),
      target: (match?.[1] || match?.[2] || "").replace(/["']/g, "").trim(),
    }),
  },
  // 6. Delete File
  {
    type: "delete-file",
    regex: /^(?:(?:hey|hi|ok)?\s*voco[,.]?\s*)?(?:delete|remove|destroy|trash)\s+(?:the\s+)?(?:file(?:\s+(?:named|called))?\s+["']?([a-zA-Z0-9_\-./]+)["']?|["']?([a-zA-Z0-9_\-./]+)["']?\s+file|["']?([a-zA-Z0-9_\-./]+\.[a-zA-Z0-9]+)["']?|["']?([a-zA-Z0-9_\-./]+)["']?)$/i,
    feedback: (match) => {
      const name = (match?.[1] || match?.[2] || match?.[3] || match?.[4] || "file").replace(/["']/g, "").trim();
      return `Deleted ${name}.`;
    },
    extractPayload: (match) => ({
      name: (match?.[1] || match?.[2] || match?.[3] || match?.[4] || "").replace(/["']/g, "").trim(),
      path: (match?.[1] || match?.[2] || match?.[3] || match?.[4] || "").replace(/["']/g, "").trim(),
    }),
  },
  // 7. Open Workspace
  {
    type: "open-workspace",
    regex: /(?:open|go to|launch|switch to)(?:\s+my)?\s+workspace/i,
    feedback: "Opening workspace.",
  },
  // 8. Create File & Folder
  {
    type: "create-file",
    regex: /(?:create|make|add|new)\s+(?:a\s+)?file(?:\s+(?:named|called)?\s*["']?([a-zA-Z0-9_\-./]+)["']?)?/i,
    feedback: (match) => {
      const name = (match?.[1] || "").replace(/["']/g, "").trim();
      return name ? `Creating ${name}.` : "Creating new file.";
    },
    extractPayload: (match) => ({
      name: (match?.[1] || "").replace(/["']/g, "").trim(),
    }),
  },
  {
    type: "create-folder",
    regex: /(?:create|make|add|new)\s+(?:a\s+)?folder(?:\s+(?:named|called)?\s*["']?([a-zA-Z0-9_\-./]+)["']?)?/i,
    feedback: (match) => {
      const name = (match?.[1] || "").replace(/["']/g, "").trim();
      return name ? `Creating folder ${name}.` : "Creating new folder.";
    },
    extractPayload: (match) => ({
      name: (match?.[1] || "").replace(/["']/g, "").trim(),
    }),
  },
  // 9. Navigation & Utilities
  {
    type: "toggle-theme",
    regex: /(?:switch|toggle|change)(?:\s+to)?\s+(?:the\s+)?(?:theme|dark mode|light mode)/i,
    feedback: "Switching theme.",
  },
  {
    type: "open-git",
    regex: /(?:open|show|view|toggle)\s+(?:the\s+)?(?:git|source control|repository)/i,
    feedback: "Opening source control.",
  },
  {
    type: "save-file",
    regex: /(?:save|persist)(?:\s+this|\s+the)?\s+file/i,
    feedback: "Saved active file.",
  },
  {
    type: "toggle-explorer",
    regex: /toggle\s+(?:the\s+)?(?:explorer|files|file tree|sidebar)/i,
    feedback: "Toggling explorer.",
  },
];

export default function VocoAssistant() {
  const location = useLocation();
  const navigate = useNavigate();
  const { accessToken } = useAuth();

  // Assistant states
  const [isOpen, setIsOpen] = useState(false);
  const isOpenRef = useRef(false);
  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  const [orbState, setOrbState] = useState("idle"); // 'idle' | 'listening' | 'thinking' | 'speaking'
  const [transcript, setTranscript] = useState("");
  const [lastAction, setLastAction] = useState(null);
  const [aiResponse, setAiResponse] = useState(null);
  const [textInput, setTextInput] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showGreetingToast, setShowGreetingToast] = useState(false);
  const [isEditorAIOpen, setIsEditorAIOpen] = useState(false);

  useEffect(() => {
    const handleAIPanelToggle = (e) => {
      setIsEditorAIOpen(Boolean(e.detail?.open));
    };
    window.addEventListener("vocode-ai-panel-toggle", handleAIPanelToggle);
    return () => window.removeEventListener("vocode-ai-panel-toggle", handleAIPanelToggle);
  }, []);

  useEffect(() => {
    if (!location.pathname.startsWith("/workspace")) {
      setIsEditorAIOpen(false);
    }
  }, [location.pathname]);

  // Draggable Orb & Compact Card Positions
  const [orbPos, setOrbPos] = useState(() => {
    try {
      const saved = localStorage.getItem("voco_orb_pos");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed?.x === "number" && typeof parsed?.y === "number") {
          return parsed;
        }
      }
    } catch {}
    return null;
  });
  const [isDraggingOrb, setIsDraggingOrb] = useState(false);
  const orbDragRef = useRef({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });
  const standbyBtnRef = useRef(null);

  const [cardPos, setCardPos] = useState(null);
  const cardDragRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });
  const cardElRef = useRef(null);

  useEffect(() => {
    const clampOrb = () => {
      setOrbPos((prev) => {
        if (!prev) return prev;
        const maxX = Math.max(8, window.innerWidth - 46);
        const maxY = Math.max(8, window.innerHeight - 46);
        return {
          x: Math.min(Math.max(8, prev.x), maxX),
          y: Math.min(Math.max(8, prev.y), maxY),
        };
      });
    };
    window.addEventListener("resize", clampOrb);
    return () => window.removeEventListener("resize", clampOrb);
  }, []);

  const handleOrbPointerDown = (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const rect = standbyBtnRef.current?.getBoundingClientRect();
    if (!rect) return;
    orbDragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    };
    setIsDraggingOrb(true);

    const onMove = (ev) => {
      if (!orbDragRef.current.active) return;
      const dx = ev.clientX - orbDragRef.current.startX;
      const dy = ev.clientY - orbDragRef.current.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        orbDragRef.current.moved = true;
      }
      const maxX = Math.max(8, window.innerWidth - 46);
      const maxY = Math.max(8, window.innerHeight - 46);
      const nextPos = {
        x: Math.min(Math.max(8, orbDragRef.current.origX + dx), maxX),
        y: Math.min(Math.max(8, orbDragRef.current.origY + dy), maxY),
      };
      setOrbPos(nextPos);
    };

    const onUp = () => {
      orbDragRef.current.active = false;
      setIsDraggingOrb(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setOrbPos((latest) => {
        if (latest) {
          try {
            localStorage.setItem("voco_orb_pos", JSON.stringify(latest));
          } catch {}
        }
        return latest;
      });
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleCardPointerDown = (e) => {
    if (e.target.closest("button")) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const rect = cardElRef.current?.getBoundingClientRect();
    if (!rect) return;
    cardDragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    };

    const onMove = (ev) => {
      if (!cardDragRef.current.active) return;
      const dx = ev.clientX - cardDragRef.current.startX;
      const dy = ev.clientY - cardDragRef.current.startY;
      const maxX = Math.max(8, window.innerWidth - rect.width - 8);
      const maxY = Math.max(8, window.innerHeight - rect.height - 8);
      setCardPos({
        x: Math.min(Math.max(8, cardDragRef.current.origX + dx), maxX),
        y: Math.min(Math.max(8, cardDragRef.current.origY + dy), maxY),
      });
    };

    const onUp = () => {
      cardDragRef.current.active = false;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Live Hardware Microphone & Audio Meter States
  const [micActive, setMicActive] = useState(false);
  const [micPermission, setMicPermission] = useState("unknown");
  const [audioLevel, setAudioLevel] = useState(0);
  const [micDevices, setMicDevices] = useState([]);
  const [selectedMicId, setSelectedMicId] = useState(() => {
    return localStorage.getItem("vocode_mic_device_id") || "";
  });
  const [micMuted, setMicMuted] = useState(() => {
    return localStorage.getItem("vocode_mic_muted") === "1";
  });
  const [sttMode, setSttMode] = useState(() => {
    const saved = localStorage.getItem("vocode_stt_mode");
    if (saved === "direct" || saved === "auto") return saved;
    return typeof window !== "undefined" && window.electronAPI?.isElectron ? "direct" : "auto";
  });
  const [isRecordingDirect, setIsRecordingDirect] = useState(false);

  const mediaStreamRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animFrameRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const vadHeardSpeechRef = useRef(false);
  const vadSilenceTimerRef = useRef(null);
  const isRecordingDirectRef = useRef(false);
  const directCooldownUntilRef = useRef(0);
  const sttModeRef = useRef(sttMode);
  const micMutedRef = useRef(micMuted);
  const selectedMicIdRef = useRef(selectedMicId);
  const speechNetworkFailuresRef = useRef(0);

  const recognitionRef = useRef(null);
  const isListeningRef = useRef(false);
  const isListeningEnabledRef = useRef(!micMuted);
  const restartTimerRef = useRef(null);
  const autoDismissTimerRef = useRef(null);
  const interimCommitTimerRef = useRef(null);
  const lastCommittedRef = useRef({ text: "", time: 0 });
  const orbStateRef = useRef("idle");
  const voiceHistoryRef = useRef([]);
  const hasDeniedPermissionRef = useRef(false);

  useEffect(() => {
    orbStateRef.current = orbState;
  }, [orbState]);

  useEffect(() => {
    sttModeRef.current = sttMode;
    localStorage.setItem("vocode_stt_mode", sttMode);
  }, [sttMode]);

  useEffect(() => {
    micMutedRef.current = micMuted;
    isListeningEnabledRef.current = !micMuted;
    localStorage.setItem("vocode_mic_muted", micMuted ? "1" : "0");
  }, [micMuted]);

  useEffect(() => {
    selectedMicIdRef.current = selectedMicId;
    if (selectedMicId) {
      localStorage.setItem("vocode_mic_device_id", selectedMicId);
    } else {
      localStorage.removeItem("vocode_mic_device_id");
    }
  }, [selectedMicId]);

  const refreshMicDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices.filter((d) => d.kind === "audioinput");
      setMicDevices(inputs);
    } catch {}
  }, []);

  // 2. Hardware Microphone Acquisition (Audio Meter Wave Visualizer)
  const initMicrophone = useCallback(async (overrideDeviceId = null) => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return false;
      }
      if (micMutedRef.current) {
        setMicActive(false);
        return false;
      }

      const targetDeviceId = overrideDeviceId !== null ? overrideDeviceId : selectedMicIdRef.current;

      // Reuse active live audio stream if device hasn't changed
      if (overrideDeviceId === null && mediaStreamRef.current && mediaStreamRef.current.active) {
        const liveTracks = mediaStreamRef.current
          .getAudioTracks()
          .filter((t) => t.readyState === "live");
        if (liveTracks.length > 0) {
          liveTracks.forEach((t) => {
            t.enabled = !micMutedRef.current;
          });
          setMicActive(!micMutedRef.current);
          setMicPermission("granted");
          return true;
        }
      }

      if (overrideDeviceId !== null && mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }

      const audioConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(targetDeviceId ? { deviceId: { exact: targetDeviceId } } : {}),
      };

      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      } catch (exactErr) {
        // Fallback to default mic if saved deviceId is no longer connected
        if (targetDeviceId) {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
          setSelectedMicId("");
        } else {
          throw exactErr;
        }
      }

      mediaStreamRef.current = stream;
      setMicActive(true);
      setMicPermission("granted");
      hasDeniedPermissionRef.current = false;
      refreshMicDevices();

      // Hook stream to Web Audio API for real-time waveform reactions
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          if (!audioContextRef.current || audioContextRef.current.state === "closed") {
            audioContextRef.current = new AudioCtx();
          }
          if (audioContextRef.current.state === "suspended") {
            await audioContextRef.current.resume();
          }
          const source = audioContextRef.current.createMediaStreamSource(stream);
          const analyser = audioContextRef.current.createAnalyser();
          analyser.fftSize = 64;
          analyser.smoothingTimeConstant = 0.55;
          source.connect(analyser);
          analyserRef.current = analyser;

          const pcmData = new Uint8Array(analyser.frequencyBinCount);
          const updateAudioMeter = () => {
            if (!analyserRef.current) return;
            analyserRef.current.getByteFrequencyData(pcmData);
            let sum = 0;
            for (let i = 0; i < pcmData.length; i++) {
              sum += pcmData[i];
            }
            const avg = sum / pcmData.length;
            const level = Math.min(1, avg / 75);
            setAudioLevel(level);
            animFrameRef.current = requestAnimationFrame(updateAudioMeter);
          };
          if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
          updateAudioMeter();
        }
      } catch (audioErr) {
        console.warn("Audio meter setup notice:", audioErr);
      }

      return true;
    } catch (err) {
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        hasDeniedPermissionRef.current = true;
        setMicPermission("denied");
      }
      setMicActive(false);
      return false;
    }
  }, [refreshMicDevices]);

  // 3. Continuous Background Speech Recognition for Wake Word & Commands
  const startListening = useCallback(() => {
    if (hasDeniedPermissionRef.current || !isListeningEnabledRef.current || micMutedRef.current) return;
    if (sttModeRef.current === "direct") return;

    const SpeechRecognition =
      typeof window !== "undefined"
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : null;

    if (!SpeechRecognition) {
      setSttMode("direct");
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.abort();
      } catch {}
    }

    try {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        isListeningRef.current = true;
        setMicActive(true);
        if (isOpenRef.current) setOrbState("listening");
      };

      rec.onresult = (event) => {
        // Prevent echo / self-hearing while Voco is speaking or thinking
        if (orbStateRef.current === "speaking" || orbStateRef.current === "thinking") {
          return;
        }

        let interimText = "";
        let finalText = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) {
            finalText += res[0].transcript;
          } else {
            interimText += res[0].transcript;
          }
        }

        const spoken = (finalText || interimText).trim();
        if (!spoken) return;

        setTranscript(spoken);
        checkWakeWord(spoken);

        if (finalText.trim()) {
          if (interimCommitTimerRef.current) {
            clearTimeout(interimCommitTimerRef.current);
            interimCommitTimerRef.current = null;
          }
          const cleanFinal = finalText.trim();
          const now = Date.now();
          // Deduplicate if interim timer already committed this exact utterance
          if (
            lastCommittedRef.current.text &&
            now - lastCommittedRef.current.time < 2800 &&
            (cleanFinal.toLowerCase() === lastCommittedRef.current.text.toLowerCase() ||
              cleanFinal.toLowerCase().startsWith(lastCommittedRef.current.text.toLowerCase()))
          ) {
            return;
          }
          lastCommittedRef.current = { text: cleanFinal, time: now };
          handleFinalSpokenText(cleanFinal);
          return;
        }

        // Fast 380ms silence auto-commit on interim speech for ultra-low STT latency
        if (interimText.trim()) {
          const candidate = interimText.trim();
          const hasWake = /^(?:hey|hi|ok)?\s*(?:voco|voko|boco|vocode)/i.test(candidate);
          if (isOpenRef.current || hasWake) {
            if (interimCommitTimerRef.current) {
              clearTimeout(interimCommitTimerRef.current);
            }
            interimCommitTimerRef.current = setTimeout(() => {
              interimCommitTimerRef.current = null;
              if (orbStateRef.current === "speaking" || orbStateRef.current === "thinking") return;
              lastCommittedRef.current = { text: candidate, time: Date.now() };
              handleFinalSpokenText(candidate);
            }, 380);
          }
        }
      };

      rec.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          hasDeniedPermissionRef.current = true;
          setMicPermission("denied");
          setMicActive(false);
          if (restartTimerRef.current) {
            clearTimeout(restartTimerRef.current);
            restartTimerRef.current = null;
          }
          return;
        }
        if (e.error === "network" || e.error === "audio-capture") {
          speechNetworkFailuresRef.current += 1;
          // In Electron or offline SpeechRecognition, auto-switch to Direct Mic audio capture
          if (speechNetworkFailuresRef.current >= 2) {
            setSttMode("direct");
            if (restartTimerRef.current) {
              clearTimeout(restartTimerRef.current);
              restartTimerRef.current = null;
            }
          }
          return;
        }
        if (e.error === "no-speech" || e.error === "aborted") {
          // Normal background silence, Chrome will call onend to recycle
          return;
        }
        console.warn("Speech recognition notice:", e.error);
      };

      rec.onend = () => {
        isListeningRef.current = false;
        if (restartTimerRef.current) {
          clearTimeout(restartTimerRef.current);
          restartTimerRef.current = null;
        }

        if (hasDeniedPermissionRef.current || !isListeningEnabledRef.current) {
          return;
        }

        // ALWAYS restart continuous listening in the background (250ms backoff)
        restartTimerRef.current = setTimeout(() => {
          if (isListeningEnabledRef.current && !hasDeniedPermissionRef.current) {
            startListening();
          }
        }, 250);
      };

      recognitionRef.current = rec;
      rec.start();
    } catch (err) {
      if (err.name === "NotAllowedError") {
        hasDeniedPermissionRef.current = true;
      }
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      restartTimerRef.current = setTimeout(() => {
        if (isListeningEnabledRef.current && !hasDeniedPermissionRef.current) {
          startListening();
        }
      }, 750);
    }
  }, []);

  // Check for "Hey Voco" wake word
  const checkWakeWord = (phrase) => {
    const lower = phrase.toLowerCase().trim();
    if (
      lower.includes("hey voco") ||
      lower.includes("hey voko") ||
      lower.includes("voco") ||
      lower.includes("voko") ||
      lower.includes("hi voco") ||
      lower.includes("ok voco") ||
      lower.includes("wake up voco")
    ) {
      if (!isOpenRef.current) {
        handleWakeUp();
      }
    }
  };

  // Direct Audio Recorder + VAD (works reliably in Electron & offline Web Speech)
  const stopDirectRecording = useCallback(() => {
    if (vadSilenceTimerRef.current) {
      clearTimeout(vadSilenceTimerRef.current);
      vadSilenceTimerRef.current = null;
    }
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== "inactive") {
      try {
        mr.stop();
      } catch {}
    }
    isRecordingDirectRef.current = false;
    setIsRecordingDirect(false);
  }, []);

  const startDirectRecording = useCallback(async ({ isBackgroundWake = false } = {}) => {
    if (micMutedRef.current && isBackgroundWake) return;
    if (micMutedRef.current) {
      setMicMuted(false);
      micMutedRef.current = false;
      isListeningEnabledRef.current = true;
    }
    const ok = await initMicrophone();
    if (!ok || !mediaStreamRef.current) return;

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      if (!isBackgroundWake) {
        stopDirectRecording();
      }
      return;
    }

    try {
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const mr = new MediaRecorder(mediaStreamRef.current, { mimeType });
      recordedChunksRef.current = [];
      vadHeardSpeechRef.current = false;

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      mr.onstop = async () => {
        isRecordingDirectRef.current = false;
        setIsRecordingDirect(false);
        directCooldownUntilRef.current = Date.now() + 900;
        if (vadSilenceTimerRef.current) {
          clearTimeout(vadSilenceTimerRef.current);
          vadSilenceTimerRef.current = null;
        }
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        recordedChunksRef.current = [];
        if (blob.size < 1000) {
          if (isOpenRef.current) setOrbState("listening");
          return;
        }
        const reader = new FileReader();
        reader.onloadend = async () => {
          const dataUrl = String(reader.result || "");
          const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : "";
          if (!base64) return;
          if (!isBackgroundWake) {
            setTranscript("Processing voice...");
          }
          await queryAI("", { data: base64, mimeType }, { isBackgroundWake });
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = mr;
      isRecordingDirectRef.current = true;
      mr.start(150);
      setIsRecordingDirect(true);
      if (!isBackgroundWake) {
        setOrbState("listening");
        setTranscript("Listening (Direct Mic)...");
      }

      // Auto-stop after 600ms of silence once speech starts (or 6.5s max)
      const startedAt = Date.now();
      const checkVad = () => {
        if (!mediaRecorderRef.current || mediaRecorderRef.current.state === "inactive") return;
        const pcm = analyserRef.current
          ? new Uint8Array(analyserRef.current.frequencyBinCount)
          : null;
        let avg = 0;
        if (pcm && analyserRef.current) {
          analyserRef.current.getByteFrequencyData(pcm);
          for (let i = 0; i < pcm.length; i++) avg += pcm[i];
          avg /= pcm.length;
        }
        if (avg > 14) {
          vadHeardSpeechRef.current = true;
          if (vadSilenceTimerRef.current) {
            clearTimeout(vadSilenceTimerRef.current);
            vadSilenceTimerRef.current = null;
          }
        } else if (vadHeardSpeechRef.current && !vadSilenceTimerRef.current) {
          vadSilenceTimerRef.current = setTimeout(() => {
            stopDirectRecording();
          }, 600);
        }
        if (Date.now() - startedAt > 6500) {
          stopDirectRecording();
          return;
        }
        requestAnimationFrame(checkVad);
      };
      requestAnimationFrame(checkVad);
    } catch (err) {
      console.warn("Direct mic recording error:", err);
      isRecordingDirectRef.current = false;
      setIsRecordingDirect(false);
    }
  }, [initMicrophone, stopDirectRecording]);

  const toggleMicMute = useCallback(async () => {
    const nextMuted = !micMutedRef.current;
    setMicMuted(nextMuted);
    micMutedRef.current = nextMuted;
    isListeningEnabledRef.current = !nextMuted;

    if (nextMuted) {
      stopDirectRecording();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.abort();
        } catch {}
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
      }
      setMicActive(false);
      setOrbState("idle");
      playVocaSound("toggle-off");
    } else {
      playVocaSound("toggle-on");
      await initMicrophone();
      if (sttModeRef.current === "direct") {
        startDirectRecording();
      } else {
        startListening();
        setOrbState("listening");
      }
    }
  }, [initMicrophone, startDirectRecording, startListening, stopDirectRecording]);

  const handleWakeUp = async () => {
    if (autoDismissTimerRef.current) {
      clearTimeout(autoDismissTimerRef.current);
      autoDismissTimerRef.current = null;
    }
    stopVocaSpeech();
    hasDeniedPermissionRef.current = false;
    setIsOpen(true);
    setOrbState(micMutedRef.current ? "idle" : "listening");
    setTranscript(micMutedRef.current ? "Mic muted — unmute or type below" : "Listening...");
    playVocaSound("open"); // Instant Siri chime so user can speak immediately without TTS collision
    if (!micMutedRef.current) {
      await initMicrophone();
      if (sttModeRef.current === "direct") {
        startDirectRecording();
      } else if (!isListeningRef.current) {
        startListening();
      }
    }
  };

  // Continuous background Voice Activity Detection (VAD) for Direct Mic mode ("Hey Voco" + hands-free commands)
  useEffect(() => {
    if (sttMode !== "direct" || micMuted) return;

    let active = true;
    const intervalId = setInterval(() => {
      if (!active) return;
      if (micMutedRef.current || sttModeRef.current !== "direct") return;
      if (hasDeniedPermissionRef.current) return;
      if (isRecordingDirectRef.current) return;
      if (Date.now() < directCooldownUntilRef.current) return;
      if (orbStateRef.current === "speaking" || orbStateRef.current === "thinking") return;
      if (!analyserRef.current) return;

      const pcm = new Uint8Array(analyserRef.current.frequencyBinCount);
      analyserRef.current.getByteFrequencyData(pcm);
      let sum = 0;
      for (let i = 0; i < pcm.length; i++) sum += pcm[i];
      const avg = sum / pcm.length;

      // Trigger automatic capture when speech is detected
      if (avg > 16) {
        startDirectRecording({ isBackgroundWake: !isOpenRef.current });
      }
    }, 120);

    return () => {
      active = false;
      clearInterval(intervalId);
    };
  }, [sttMode, micMuted, startDirectRecording]);

  // Check existing permissions, start continuous listening & hook gestures
  useEffect(() => {
    isListeningEnabledRef.current = true;

    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions
        .query({ name: "microphone" })
        .then((permStatus) => {
          setMicPermission(permStatus.state);
          if (permStatus.state === "denied") {
            hasDeniedPermissionRef.current = true;
          } else {
            hasDeniedPermissionRef.current = false;
            startListening();
          }
          permStatus.onchange = () => {
            setMicPermission(permStatus.state);
            if (permStatus.state === "denied") {
              hasDeniedPermissionRef.current = true;
              setMicActive(false);
            } else {
              hasDeniedPermissionRef.current = false;
              startListening();
              initMicrophone();
            }
          };
        })
        .catch(() => {});
    }

    // Immediately kick off speech recognition!
    startListening();
    initMicrophone();

    // Hook user interactions (click / typing) to ensure audio context & speech recognition are active
    const handleUserGesture = () => {
      if (!isListeningRef.current && !hasDeniedPermissionRef.current) {
        startListening();
      }
      initMicrophone();
    };

    const handleVoiceToggle = () => {
      if (isOpenRef.current) {
        handleDismiss();
      } else {
        handleWakeUp();
      }
    };

    window.addEventListener("pointerdown", handleUserGesture);
    window.addEventListener("keydown", handleUserGesture);
    window.addEventListener("click", handleUserGesture);
    window.addEventListener("vocode-toggle-voice", handleVoiceToggle);
    if (navigator.mediaDevices?.addEventListener) {
      navigator.mediaDevices.addEventListener("devicechange", refreshMicDevices);
    }

    return () => {
      isListeningEnabledRef.current = false;
      window.removeEventListener("pointerdown", handleUserGesture);
      window.removeEventListener("keydown", handleUserGesture);
      window.removeEventListener("click", handleUserGesture);
      window.removeEventListener("vocode-toggle-voice", handleVoiceToggle);
      if (navigator.mediaDevices?.removeEventListener) {
        navigator.mediaDevices.removeEventListener("devicechange", refreshMicDevices);
      }
      if (vadSilenceTimerRef.current) clearTimeout(vadSilenceTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch {}
      }
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      if (autoDismissTimerRef.current) clearTimeout(autoDismissTimerRef.current);
      if (interimCommitTimerRef.current) clearTimeout(interimCommitTimerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.abort();
        } catch {}
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioContextRef.current && audioContextRef.current.state !== "closed") {
        try {
          audioContextRef.current.close();
        } catch {}
      }
    };
  }, [startListening, initMicrophone]);

  // 4. Process Final Spoken Text / Voice Commands
  const handleFinalSpokenText = async (rawText) => {
    if (!rawText) return;
    const clean = rawText
      .replace(/^(?:hey|hi|ok)\s+(?:voco|voko|boco|vocode)[,.]?\s*/i, "")
      .replace(/^(?:voco|voko|boco|vocode)[,.]?\s*/i, "")
      .replace(/^(?:please|kindly|just|can\s+you|could\s+you|would\s+you)\s+/i, "")
      .replace(/\s+(?:please|for\s+me)$/i, "")
      .trim();

    setTranscript(rawText);

    // If user says just "Hey Voco", wake up and acknowledge
    if (/^(?:hey|hi|ok)?\s*(?:voco|voko|boco|vocode)\s*$/i.test(rawText)) {
      handleWakeUp();
      return;
    }

    // Check against system voice commands
    let matchedCommand = null;
    let matchResult = null;
    for (const cmd of COMMAND_PATTERNS) {
      const match = clean.match(cmd.regex) || rawText.match(cmd.regex);
      if (match) {
        matchedCommand = cmd;
        matchResult = match;
        break;
      }
    }

    if (matchedCommand) {
      if (!isOpenRef.current) {
        setIsOpen(true);
      }
      executeVoiceCommand(matchedCommand, matchResult);
    } else {
      // Connect to AI for coding questions & instructions if addressed or HUD is active
      const isAddressed =
        /^(?:hey|hi|ok)?\s*(?:voco|voko|boco|vocode)/i.test(rawText) || isOpenRef.current;
      if (isAddressed) {
        if (!isOpenRef.current) setIsOpen(true);
        await queryAI(clean || rawText);
      }
    }
  };

  // Helper to dispatch voice actions into workspace / navigation
  const dispatchActionToWorkspace = async (actionType, payload = {}, feedbackText = "") => {
    const isWorkspaceAction = [
      "open-workspace",
      "open-folder",
      "delete-folder",
      "open-file",
      "close-file",
      "close-all-tabs",
      "delete-file",
      "delete_file",
      "write-file",
      "write_file",
      "open-terminal",
      "close-terminal",
      "new-terminal",
      "clear-terminal",
      "maximize-terminal",
      "restore-terminal",
      "run-code",
      "run-project",
      "create-file",
      "create-folder",
      "save-file",
      "open-git",
      "open-search",
      "open-debug",
      "open-extensions",
      "open-explorer",
      "close-explorer",
      "toggle-explorer",
      "open-ai",
      "close-ai",
      "toggle-ai",
      "open-preview",
      "close-preview",
      "open-output",
      "open-problems",
      "open-command-palette",
      "close-command-palette",
      "split-editor",
      "close-split-editor",
      "open-settings",
      "close-settings",
      "toggle-settings",
      "change-runtime",
      "install-runtime",
      "workspace-tab",
    ].includes(actionType);

    const isInWorkspace = location.pathname.startsWith("/workspace/");

    if (isInWorkspace) {
      // User is already in the workspace - dispatch action directly! NEVER navigate away!
      const event = new CustomEvent("vocode-voice-action", {
        detail: {
          type: actionType,
          action: actionType,
          payload,
          feedback: feedbackText,
        },
      });
      window.dispatchEvent(event);
    } else if (isWorkspaceAction) {
      // User is outside the workspace (e.g. on Landing or Dashboard)
      if (!accessToken) {
        speakVocaText("Please sign in to access your workspace.");
        navigate("/login");
        return;
      }

      // Store pending action in sessionStorage so Workspace executes it on mount
      sessionStorage.setItem(
        "vocode_pending_voice_action",
        JSON.stringify({
          type: actionType,
          action: actionType,
          payload,
          feedback: feedbackText,
        })
      );

      // Resolve target workspace ID
      let targetWsId = localStorage.getItem("vocode_recent_workspace");
      if (!targetWsId) {
        try {
          const { listWorkspaces } = await import("../../services/workspaceApi");
          const list = await listWorkspaces(accessToken);
          if (Array.isArray(list) && list.length > 0) {
            targetWsId = list[0]._id || list[0].id;
            localStorage.setItem("vocode_recent_workspace", targetWsId);
          }
        } catch (err) {
          console.warn("Could not fetch workspaces:", err);
        }
      }

      if (targetWsId) {
        const { getWorkspaceNavTarget } = await import("../../utils/workspaceUrl");
        const target = getWorkspaceNavTarget(targetWsId);
        navigate(target.path, { state: target.state });
      } else {
        // No workspace exists yet, take them to dashboard
        navigate("/dashboard");
      }
    } else if (actionType === "open-home") {
      navigate("/");
    } else if (actionType === "open-login") {
      navigate("/login");
    } else if (actionType === "open-signup") {
      navigate("/signup");
    } else if (actionType === "open-forgot") {
      navigate("/forgot");
    } else if (actionType === "open-dashboard") {
      if (location.pathname === "/dashboard") {
        window.dispatchEvent(
          new CustomEvent("vocode-voice-action", {
            detail: { type: "dashboard-tab", action: "dashboard-tab", payload: { tab: "workspaces" } },
          })
        );
      } else {
        try {
          sessionStorage.setItem("vocode_pending_dashboard_tab", "workspaces");
        } catch {}
        navigate("/dashboard");
      }
    } else if (actionType === "dashboard-tab") {
      const targetTab = payload?.tab || "workspaces";
      if (!accessToken) {
        speakVocaText("Please sign in to access your dashboard.");
        navigate("/login");
        return;
      }
      if (location.pathname === "/dashboard") {
        window.dispatchEvent(
          new CustomEvent("vocode-voice-action", {
            detail: { type: "dashboard-tab", action: "dashboard-tab", payload: { tab: targetTab } },
          })
        );
      } else {
        try {
          sessionStorage.setItem("vocode_pending_dashboard_tab", targetTab);
        } catch {}
        navigate("/dashboard");
      }
    } else if (actionType === "open-docs") {
      navigate("/docs");
    } else if (actionType === "toggle-theme") {
      const current = document.documentElement.getAttribute("data-theme") || "dark";
      const next = current === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("vocode_theme", next);
      window.dispatchEvent(new CustomEvent("vocode-theme-toggle", { detail: { theme: next } }));
    } else if (actionType === "open-settings") {
      if (isInWorkspace) {
        window.dispatchEvent(
          new CustomEvent("vocode-voice-action", {
            detail: { type: "toggle-settings", action: "toggle-settings" },
          })
        );
      } else if (location.pathname === "/dashboard") {
        window.dispatchEvent(
          new CustomEvent("vocode-voice-action", {
            detail: { type: "dashboard-tab", action: "dashboard-tab", payload: { tab: "settings" } },
          })
        );
      } else {
        try {
          sessionStorage.setItem("vocode_pending_dashboard_tab", "settings");
        } catch {}
        navigate("/dashboard");
      }
    }
  };

  // 5. Voice Command Execution Engine
  const executeVoiceCommand = async (cmd, match) => {
    if (autoDismissTimerRef.current) clearTimeout(autoDismissTimerRef.current);

    setOrbState("speaking");
    const feedbackText =
      typeof cmd.feedback === "function" ? cmd.feedback(match) : cmd.feedback;
    setLastAction(feedbackText);
    playVocaSound("chirp");

    if (soundEnabled) {
      speakVocaText(feedbackText, () => {
        setOrbState("idle");
        // Auto-dismiss after speaking feedback
        if (autoDismissTimerRef.current) clearTimeout(autoDismissTimerRef.current);
        autoDismissTimerRef.current = setTimeout(() => {
          handleDismiss();
        }, 2000);
      });
    } else {
      setTimeout(() => {
        setOrbState("idle");
        handleDismiss();
      }, 2500);
    }

    const rawPayload =
      typeof cmd.extractPayload === "function"
        ? cmd.extractPayload(match)
        : {
            name: match?.[1] || match?.[2] || match?.[3] || "",
            target: match?.[1] || match?.[2] || match?.[3] || "",
          };

    // Clean payload strings (strip surrounding quotes, whitespace)
    const payload = {};
    for (const key in rawPayload) {
      payload[key] =
        typeof rawPayload[key] === "string"
          ? rawPayload[key].replace(/^["']|["']$/g, "").trim()
          : rawPayload[key];
    }

    await dispatchActionToWorkspace(cmd.type, payload, feedbackText);
  };

  // 6. Connect to AI Engine
  const queryAI = async (prompt, audioPayload = null, { isBackgroundWake = false } = {}) => {
    if (autoDismissTimerRef.current) clearTimeout(autoDismissTimerRef.current);
    if (!isBackgroundWake) {
      setOrbState("thinking");
      setAiResponse(null);
      playVocaSound("ping");
    }

    try {
      const activeWorkspaceId = localStorage.getItem("vocode_recent_workspace");
      const activeFile = localStorage.getItem("vocode_active_file") || null;
      const historyToSend = voiceHistoryRef.current.slice(-6);
      const res = await askVoiceAI(
        accessToken,
        prompt,
        activeWorkspaceId,
        activeFile,
        historyToSend,
        audioPayload
      );

      const spokenTranscript = (res?.transcript || "").trim();

      // If captured in background standby (Direct Mic wake-word listener), ignore anything without wake word
      if (isBackgroundWake) {
        const hasWake =
          /(?:hey|hi|ok|wake\s+up)?\s*(?:voco|voko|boco|vocode)/i.test(spokenTranscript);
        if (!hasWake) {
          return;
        }
        // Wake word only -> open HUD and listen for the actual command
        if (/^(?:hey|hi|ok)?\s*(?:voco|voko|boco|vocode)[.!?\s]*$/i.test(spokenTranscript)) {
          await handleWakeUp();
          return;
        }
        // Wake word + command in one sentence -> open HUD and execute
        setIsOpen(true);
      }

      if (spokenTranscript) {
        setTranscript(spokenTranscript);

        // If audio was transcribed and matches a local IDE command, run it directly
        if (audioPayload && !res?.action?.type) {
          const cleanSpoken = spokenTranscript
            .replace(/^(?:hey|hi|ok)\s+(?:voco|voko|boco|vocode)[,.]?\s*/i, "")
            .replace(/^(?:voco|voko|boco|vocode)[,.]?\s*/i, "")
            .trim();
          for (const cmd of COMMAND_PATTERNS) {
            const match = cleanSpoken.match(cmd.regex) || spokenTranscript.match(cmd.regex);
            if (match) {
              executeVoiceCommand(cmd, match);
              return;
            }
          }
        }
      }

      let aiText =
        res?.reply ||
        (typeof res === "string" ? res : "Done.");

      // Clean out identity if not specifically requested
      const isAskingIdentity = /(?:who\s+(?:are\s+you|is\s+voco)|what\s+is\s+your\s+name|what\s+are\s+you|introduce\s+yourself)/i.test(prompt || spokenTranscript);
      if (!isAskingIdentity && typeof aiText === "string") {
        aiText = aiText
          .replace(/^(?:(?:hello|hey|hi)[,\s]*)?(?:I'm|I am)\s+Voco[,\w\s]*?(?:\.|\!|\:|\—|-)\s*/i, "")
          .replace(/^(?:(?:hello|hey|hi)[,\s]*)?as\s+Voco[,\w\s]*?(?:\.|\!|\:|\—|-)\s*/i, "")
          .replace(/^(?:I'm|I am)\s+your\s+(?:voice\s+)?(?:AI\s+)?assistant[,\w\s]*?(?:\.|\!|\:|\—|-)\s*/i, "")
          .trim();
      }

      // Strip any residual ACTION tags or JSON code blocks that might leak into the speech or UI
      aiText = aiText
        .replace(/(?:^|\n)\s*ACTION(?:\s*:\s*|\s+)?[\s\S]*$/i, "")
        .replace(/\bACTION\b\s*:?/gi, "")
        .replace(/```(?:json)?[\s\S]*?```/gi, "")
        .trim();

      if (!aiText && res?.action?.type) {
        aiText = `Done. Executed ${res.action.type.replace(/-/g, " ")}.`;
      }

      // Save turn to short-term voice history
      voiceHistoryRef.current = [
        ...voiceHistoryRef.current.slice(-5),
        { role: "user", content: prompt || spokenTranscript },
        { role: "assistant", content: aiText },
      ];

      setAiResponse(aiText);
      setOrbState("speaking");

      const returnToListening = () => {
        const shouldListen =
          isOpenRef.current &&
          !micMutedRef.current &&
          (isListeningRef.current || sttModeRef.current === "direct");
        setOrbState(shouldListen ? "listening" : "idle");
      };

      if (soundEnabled) {
        speakVocaText(aiText, returnToListening);
      } else {
        returnToListening();
      }

      // If the AI identified an executable IDE action, dispatch it to workspace directly!
      if (res?.action?.type) {
        const payload = res.action.payload || {};
        await dispatchActionToWorkspace(res.action.type, payload, aiText);
      }
    } catch (err) {
      if (isBackgroundWake) return;
      console.warn("AI connection fallback:", err);
      const fallbackMsg =
        "I couldn't reach the AI right now. Try a direct command or check your connection.";
      setAiResponse(fallbackMsg);
      setOrbState("speaking");
      const returnToListening = () => {
        const shouldListen =
          isOpenRef.current &&
          !micMutedRef.current &&
          (isListeningRef.current || sttModeRef.current === "direct");
        setOrbState(shouldListen ? "listening" : "idle");
      };
      if (soundEnabled) {
        speakVocaText(fallbackMsg, returnToListening);
      } else {
        returnToListening();
      }
    }
  };

  // 7. Manual text input submit
  const handleTextSubmit = (e) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    const q = textInput.trim();
    setTextInput("");
    handleFinalSpokenText(q);
  };

  // Dismiss overlay
  const handleDismiss = () => {
    if (autoDismissTimerRef.current) {
      clearTimeout(autoDismissTimerRef.current);
      autoDismissTimerRef.current = null;
    }
    stopVocaSpeech();
    setIsOpen(false);
    setOrbState("idle");
    setTranscript("");
    setAiResponse(null);
    setLastAction(null);
  };

  // Keyboard shortcut: Escape closes, Ctrl+Shift+V triggers
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) {
        handleDismiss();
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "v") {
        e.preventDefault();
        if (isOpen) {
          handleDismiss();
        } else {
          handleWakeUp();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  return (
    <>
      {/* 1. Landing Page Speech Banner */}
      {showGreetingToast && (
        <div className="voco-landing-greeting-toast">
          <VocoSiriOrb
            size={38}
            state="speaking"
            audioLevel={audioLevel}
            showWaveform={true}
          />
          <div className="voco-greeting-content">
            <span className="voco-greeting-title">Voco Voice AI</span>
            <span className="voco-greeting-desc">
              “Welcome to Vocodeai! Hey, I am Voco. Say <b>‘Hey Voco’</b> to command the IDE.”
            </span>
          </div>
          <button
            className="voco-toast-close"
            onClick={() => setShowGreetingToast(false)}
            title="Dismiss greeting"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* 2. Standby Floating Living AI Orb Logo (Hidden when VocodeAI Assistant panel is open in editor) */}
      {!isOpen && !isEditorAIOpen && (
        <div
          ref={standbyBtnRef}
          className={`voco-standby-logo-btn ${isDraggingOrb ? "is-dragging" : ""}`}
          style={
            orbPos
              ? { left: `${orbPos.x}px`, top: `${orbPos.y}px`, right: "auto", bottom: "auto" }
              : undefined
          }
          onPointerDown={handleOrbPointerDown}
          onClick={() => {
            if (orbDragRef.current.moved) {
              orbDragRef.current.moved = false;
              return;
            }
            handleWakeUp();
          }}
          role="button"
          tabIndex={0}
          title="Voco Voice AI (Drag to move, click to open)"
          aria-label="Voco Voice AI Assistant"
        >
          <VocoSiriOrb
            size={24}
            state={micActive ? "listening" : "idle"}
            audioLevel={audioLevel}
            showWaveform={true}
          />
        </div>
      )}

      {/* 3. Compact Siri-style Active Interface Overlay (Appears when saying 'Hey Voco' or clicking) */}
      {isOpen && (
        <div
          className="voco-assistant-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleDismiss();
          }}
        >
          <div
            ref={cardElRef}
            className="voco-siri-card"
            style={
              cardPos
                ? {
                    position: "fixed",
                    left: `${cardPos.x}px`,
                    top: `${cardPos.y}px`,
                    margin: 0,
                  }
                : undefined
            }
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header (drag handle) */}
            <div className="voco-card-header" onPointerDown={handleCardPointerDown}>
              <div className="voco-header-left">
                <VocoSiriOrb
                  size={24}
                  state={orbState}
                  audioLevel={audioLevel}
                  showWaveform={false}
                />
                <div className="voco-header-titles">
                  <span className="voco-title-text">Voco</span>
                  <span className="voco-subtitle-text">
                    {orbState === "listening"
                      ? "Listening..."
                      : orbState === "thinking"
                      ? "Thinking..."
                      : orbState === "speaking"
                      ? "Speaking..."
                      : "Say a command..."}
                  </span>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button
                  className="voco-close-btn"
                  onClick={() => setSoundEnabled((prev) => !prev)}
                  title={soundEnabled ? "Mute Voice Speech" : "Unmute Voice Speech"}
                >
                  {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                </button>
                <button
                  className="voco-close-btn"
                  onClick={handleDismiss}
                  title="Close (Esc)"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Center Stage: Compact Apple Siri Animated Energy Orb */}
            <div className="voco-card-stage">
              <VocoSiriOrb
                size={68}
                state={orbState}
                audioLevel={audioLevel}
                onClick={async () => {
                  if (isRecordingDirect) {
                    stopDirectRecording();
                    return;
                  }
                  if (orbState === "listening") {
                    setOrbState("idle");
                  } else {
                    if (micMuted) {
                      await toggleMicMute();
                    } else if (sttMode === "direct") {
                      playVocaSound("open");
                      await startDirectRecording();
                    } else {
                      playVocaSound("open");
                      setOrbState("listening");
                      await initMicrophone();
                      if (!isListeningRef.current) startListening();
                    }
                  }
                }}
              />

              <div className="voco-transcript-box">
                <div className="voco-live-transcript">
                  {transcript ? `“${transcript}”` : "What can I help you with?"}
                </div>

                {lastAction && (
                  <div className="voco-status-badge is-action">
                    <Sparkles size={11} />
                    <span>{lastAction}</span>
                  </div>
                )}
              </div>
            </div>

            {/* AI Response Box if present */}
            {aiResponse && (
              <div className="voco-ai-response-box">
                <div style={{ whiteSpace: "pre-wrap" }}>
                  {typeof aiResponse === "string"
                    ? aiResponse
                    : aiResponse?.answer ||
                      aiResponse?.title ||
                      JSON.stringify(aiResponse)}
                </div>
              </div>
            )}

            {/* Quick Voice Command Chips */}
            <div className="voco-chips-row">
              <button
                className="voco-chip-btn"
                onClick={() => handleFinalSpokenText("open the hi folder in the workspace")}
              >
                <FolderOpen size={12} />
                <span>Open "hi" Folder</span>
              </button>
              <button
                className="voco-chip-btn"
                onClick={() => handleFinalSpokenText("open terminal")}
              >
                <Terminal size={12} />
                <span>Open Terminal</span>
              </button>
              <button
                className="voco-chip-btn"
                onClick={() => handleFinalSpokenText("run the current opened file in terminal")}
              >
                <Play size={12} />
                <span>Run Current File in Terminal</span>
              </button>
              <button
                className="voco-chip-btn"
                onClick={() => handleFinalSpokenText("close the file")}
              >
                <X size={12} />
                <span>Close File</span>
              </button>
              <button
                className="voco-chip-btn"
                onClick={() => handleFinalSpokenText("create file index.js")}
              >
                <FilePlus size={12} />
                <span>Create File</span>
              </button>
              <button
                className="voco-chip-btn"
                onClick={() => handleFinalSpokenText("create folder src")}
              >
                <FolderPlus size={12} />
                <span>Create Folder</span>
              </button>
              <button
                className="voco-chip-btn"
                onClick={() => handleFinalSpokenText("open workspace")}
              >
                <LayoutDashboard size={12} />
                <span>Workspace</span>
              </button>
              <button
                className="voco-chip-btn"
                onClick={() => handleFinalSpokenText("switch theme")}
              >
                <SunMoon size={12} />
                <span>Switch Theme</span>
              </button>
            </div>

            {/* Mic Controller Bar (Device selector, Mute, Mode & Live Input Meter) */}
            <div className="voco-mic-controller">
              <button
                type="button"
                className={`voco-mic-ctrl-btn ${micMuted ? "is-muted" : "is-live"}`}
                onClick={toggleMicMute}
                title={micMuted ? "Unmute Microphone" : "Mute Microphone"}
              >
                {micMuted ? <MicOff size={13} /> : <Mic size={13} />}
                <span>{micMuted ? "Muted" : isRecordingDirect ? "Rec" : "Live"}</span>
              </button>

              <div className="voco-mic-meter" title="Live Microphone Input Level">
                <div
                  className="voco-mic-meter-fill"
                  style={{ width: `${micMuted ? 0 : Math.max(4, Math.round(audioLevel * 100))}%` }}
                />
              </div>

              <select
                className="voco-mic-select"
                value={selectedMicId}
                onChange={async (e) => {
                  const nextId = e.target.value;
                  setSelectedMicId(nextId);
                  selectedMicIdRef.current = nextId;
                  await initMicrophone(nextId);
                }}
                title="Select Microphone Input Device"
              >
                <option value="">Default Mic</option>
                {micDevices.map((dev, idx) => (
                  <option key={dev.deviceId || idx} value={dev.deviceId}>
                    {dev.label || `Microphone ${idx + 1}`}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className={`voco-mic-mode-btn ${sttMode === "direct" ? "is-direct" : ""}`}
                onClick={() => {
                  const next = sttMode === "direct" ? "auto" : "direct";
                  setSttMode(next);
                  sttModeRef.current = next;
                  if (next === "direct") {
                    if (recognitionRef.current) {
                      try {
                        recognitionRef.current.onend = null;
                        recognitionRef.current.abort();
                      } catch {}
                    }
                    startDirectRecording();
                  } else {
                    stopDirectRecording();
                    startListening();
                  }
                }}
                title="Switch between Auto Web Speech and Direct Mic Capture (recommended if Web Speech fails on Desktop)"
              >
                {sttMode === "direct" ? "Direct Mic" : "Auto STT"}
              </button>
            </div>

            {/* Text Input Fallback Bar */}
            <form className="voco-card-footer" onSubmit={handleTextSubmit}>
              <input
                type="text"
                className="voco-text-input"
                placeholder="Ask Voco or type a command..."
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
              />
              <button
                type="button"
                className={`voco-action-btn voco-mic-toggle-btn ${
                  orbState === "listening" || isRecordingDirect ? "is-active" : ""
                }`}
                onClick={async () => {
                  if (isRecordingDirect) {
                    stopDirectRecording();
                    return;
                  }
                  if (sttMode === "direct") {
                    playVocaSound("open");
                    await startDirectRecording();
                    return;
                  }
                  await toggleMicMute();
                }}
                title={
                  isRecordingDirect
                    ? "Stop & Send Voice Command"
                    : sttMode === "direct"
                    ? "Click to Speak (Direct Mic)"
                    : micMuted
                    ? "Unmute Microphone"
                    : "Mute Microphone"
                }
              >
                {micMuted ? <MicOff size={16} /> : <Mic size={16} />}
              </button>
              <button type="submit" className="voco-action-btn" title="Send to Voco">
                <Send size={15} />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
