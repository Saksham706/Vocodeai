import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  Sparkles,
  Mic,
  Code2,
  Cpu,
  Database,
  Server,
  Globe,
  Zap,
  Copy,
  Check,
  Lightbulb,
  AlertTriangle,
  Info,
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Search,
  ChevronRight,
  Terminal,
  Eye,
  FileCode2,
  FolderTree,
  ExternalLink,
  Layers,
  ShieldCheck,
  Menu,
  X,
  HardDrive,
  RefreshCw,
  Hash,
  ThumbsUp,
  ThumbsDown,
  Bookmark,
  Share2,
  CheckCircle2,
  User,
  Users,
  MessageSquare,
  KeyRound,
  Download,
  Monitor,
} from "lucide-react";
import "../styles/Documentation.css";

const DOCS_TOPICS = [
  {
    id: "overview",
    label: "What is Vocodeai?",
    category: "GETTING STARTED",
    icon: Sparkles,
    badge: "v2.0 Production",
    readTime: "5 min read",
    subheadings: [
      { id: "core-philosophy", label: "Core Philosophy" },
      { id: "autonomous-pair", label: "Autonomous AI Pair" },
      { id: "hardware-agnostic", label: "Hardware Agnostic Engine" },
      { id: "cloud-storage-preview", label: "Continuous Persistence" },
    ],
  },
  {
    id: "collaboration",
    label: "Real-Time Collaboration",
    category: "GETTING STARTED",
    icon: Users,
    badge: "Live Sync + Chat",
    readTime: "4 min read",
    subheadings: [
      { id: "collab-platform", label: "Collaborative IDE Platform" },
      { id: "collab-invites", label: "Invite Codes & Role Access" },
      { id: "collab-presence", label: "Live Sync & File Presence" },
      { id: "collab-folder-chat", label: "Folder-Based Group Chat" },
    ],
  },
  {
    id: "quickstart",
    label: "Quickstart Guide",
    category: "GETTING STARTED",
    icon: Zap,
    badge: "30-Sec Setup",
    readTime: "4 min read",
    subheadings: [
      { id: "step-1-browser", label: "1. Open in Any Browser" },
      { id: "step-2-workspace", label: "2. Create Workspace" },
      { id: "step-3-code", label: "3. Speak or Code" },
      { id: "step-4-execute", label: "4. Run in Cloud VM" },
    ],
  },
  {
    id: "pc-download",
    label: "PC Download & Desktop App",
    category: "GETTING STARTED",
    icon: Monitor,
    badge: "Windows v1.0.0",
    readTime: "2 min read",
    subheadings: [
      { id: "pc-installer-download", label: "Download Windows Installer" },
      { id: "smartscreen-launch-steps", label: "Launch & SmartScreen Steps" },
      { id: "pc-system-requirements", label: "System Requirements" },
    ],
  },
  {
    id: "any-device",
    label: "Zero Setup & Any Device",
    category: "CLOUD ARCHITECTURE",
    icon: Globe,
    badge: "Hardware Agnostic",
    readTime: "6 min read",
    subheadings: [
      { id: "device-matrix", label: "Device Capability Matrix" },
      { id: "zero-disk-footprint", label: "Why 0 MB Local Storage Matters" },
      { id: "browser-tech", label: "In-Browser Execution Stack" },
    ],
  },
  {
    id: "cloud-storage",
    label: "Cloud Storage & Persistence",
    category: "CLOUD ARCHITECTURE",
    icon: HardDrive,
    badge: "Distributed Storage",
    readTime: "5 min read",
    subheadings: [
      { id: "keystroke-sync", label: "Continuous Keystroke Sync" },
      { id: "recycle-bin", label: "Soft-Delete Recycle Bin" },
      { id: "session-handoff", label: "Cross-Device Handoff" },
      { id: "export-zip", label: "One-Click Repo Export" },
    ],
  },
  {
    id: "ai-engine",
    label: "How AI Engine Works",
    category: "AI CAPABILITIES",
    icon: Cpu,
    badge: "Gemini 2.5 + AST",
    readTime: "7 min read",
    subheadings: [
      { id: "execution-loop", label: "Bidirectional Execution Loop" },
      { id: "action-protocol", label: "Structured Action Protocol" },
      { id: "file-tree-updates", label: "Multi-File AST Context" },
    ],
  },
  {
    id: "voice-multimodal",
    label: "Voice & Vision Support",
    category: "AI CAPABILITIES",
    icon: Mic,
    badge: "Multimodal Audio",
    readTime: "6 min read",
    subheadings: [
      { id: "speech-engine", label: "Voice Engine & Wake Commands" },
      { id: "commands-cheatsheet", label: "Spoken Commands Cheatsheet" },
      { id: "vision-debugging", label: "Visual Bug & Screenshot Fixes" },
    ],
  },
  {
    id: "architecture",
    label: "System Architecture",
    category: "INFRASTRUCTURE",
    icon: Server,
    badge: "Microservices",
    readTime: "8 min read",
    subheadings: [
      { id: "arch-frontend", label: "Frontend & Monaco Editor" },
      { id: "arch-gateway", label: "WebSocket Gateway & node-pty" },
      { id: "arch-persistence", label: "MongoDB & Distributed Storage" },
      { id: "arch-sandbox", label: "Docker Micro-VM Sandboxes" },
    ],
  },
  {
    id: "runtime-versions",
    label: "Runtime & Version Manager (mise)",
    category: "INFRASTRUCTURE",
    icon: Layers,
    badge: "mise + SDKMAN!",
    readTime: "4 min read",
    subheadings: [
      { id: "mise-overview", label: "What is mise in Vocodeai?" },
      { id: "change-version-ai", label: "Change Versions via Voco & AI Assistant" },
      { id: "change-version-cli", label: "Change Versions via Terminal (CLI)" },
      { id: "api-runtime-example", label: "REST API & Code Examples" },
    ],
  },
  {
    id: "api-reference",
    label: "Code & API Reference",
    category: "DEVELOPER REFERENCE",
    icon: Code2,
    badge: "REST + WebSocket",
    readTime: "6 min read",
    subheadings: [
      { id: "api-ai-endpoint", label: "POST /api/ai Execution" },
      { id: "api-multilang-examples", label: "SDK Code Samples" },
      { id: "api-preview-routes", label: "GET /preview Live URLs" },
    ],
  },
  {
    id: "shortcuts",
    label: "Keyboard Shortcuts",
    category: "DEVELOPER REFERENCE",
    icon: Terminal,
    badge: "Cheat Sheet",
    readTime: "3 min read",
    subheadings: [
      { id: "shortcuts-global", label: "Global IDE Hotkeys" },
      { id: "shortcuts-editor", label: "Monaco Editor Shortcuts" },
      { id: "shortcuts-terminal", label: "Terminal & Drawer Toggles" },
    ],
  },
  {
    id: "best-practices",
    label: "Tips & Best Practices",
    category: "GUIDELINES",
    icon: Lightbulb,
    badge: "Pro Tips",
    readTime: "5 min read",
    subheadings: [
      { id: "prompt-targeting", label: "Target Filenames in Prompts" },
      { id: "recycle-recovery", label: "Recycle Bin Recovery Workflow" },
      { id: "stacktrace-screenshots", label: "Visual Stack Trace Debugging" },
    ],
  },
];

export default function Documentation() {
  const navigate = useNavigate();
  const location = useLocation();
  const { accessToken } = useAuth();


  const theme = "dark";

  const [activeTopicId, setActiveTopicId] = useState(() => {
    const topicParam = new URLSearchParams(location.search).get("topic");
    return DOCS_TOPICS.some((t) => t.id === topicParam) ? topicParam : "overview";
  });
  const [activeSubheadingId, setActiveSubheadingId] = useState("");
  const [progress, setProgress] = useState(0);
  const [copiedId, setCopiedId] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeApiLang, setActiveApiLang] = useState("javascript");
  const [feedbackGiven, setFeedbackGiven] = useState(null);
  const [pageShareCopied, setPageShareCopied] = useState(false);

  const mainContentRef = useRef(null);


  useEffect(() => {
    localStorage.setItem("vocode_theme", "dark");
    document.documentElement.setAttribute("data-theme", "dark");
  }, []);

  useEffect(() => {
    const topicParam = new URLSearchParams(location.search).get("topic");
    if (topicParam && DOCS_TOPICS.some((t) => t.id === topicParam)) {
      setActiveTopicId(topicParam);
      if (mainContentRef.current) {
        mainContentRef.current.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
  }, [location.search]);

  const handleEnterApp = () => {
    if (accessToken) {
      navigate("/dashboard");
    } else {
      navigate("/?auth=login");
    }
  };

  // Middle scrolling container reading progress handler
  const handleContentScroll = (e) => {
    const el = e.currentTarget;
    if (!el) return;
    const scrollTop = el.scrollTop;
    const docHeight = el.scrollHeight - el.clientHeight;
    const scrolled = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;
    setProgress(Math.min(100, Math.max(0, scrolled)));
  };

  // When changing topics, scroll the middle content area cleanly to the TOP
  const handleSelectTopic = (topicId) => {
    setActiveTopicId(topicId);
    setActiveSubheadingId("");
    setMobileSidebarOpen(false);

    if (mainContentRef.current) {
      mainContentRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Scroll to sub-heading inside the middle scrolling content area
  const handleScrollToSubheading = (subId) => {
    setActiveSubheadingId(subId);
    const el = document.getElementById(subId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleCopyCode = (id, text) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSharePage = () => {
    navigator.clipboard.writeText(window.location.href);
    setPageShareCopied(true);
    setTimeout(() => setPageShareCopied(false), 2000);
  };

  // Group topics by category
  const categories = Array.from(new Set(DOCS_TOPICS.map((s) => s.category)));

  // Filter topics based on search query
  const filteredTopics = DOCS_TOPICS.filter((s) =>
    s.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Current active topic metadata
  const currentTopic = DOCS_TOPICS.find((t) => t.id === activeTopicId) || DOCS_TOPICS[0];
  const currentIndex = DOCS_TOPICS.findIndex((s) => s.id === activeTopicId);
  const prevTopic = currentIndex > 0 ? DOCS_TOPICS[currentIndex - 1] : null;
  const nextTopic = currentIndex < DOCS_TOPICS.length - 1 ? DOCS_TOPICS[currentIndex + 1] : null;

  return (
    <div className={`docs-page-container ${theme}`}>
      {/* Background Ambience Orbs */}
      <div className="docs-ambient-glow glow-top-left" aria-hidden="true" />
      <div className="docs-ambient-glow glow-top-right" aria-hidden="true" />

      {/* Reading Progress Top Bar */}
      <div
        className="docs-reading-progress-bar"
        style={{ width: `${progress}%` }}
      />

      {/* =========================================================
         1. TOPBAR HEADER (Glassmorphic & Dual-Themed)
         ========================================================= */}
      <header className="docs-topbar">
        <div className="docs-topbar-inner">
          <div className="docs-topbar-left">
            <button
              type="button"
              className="docs-back-circle"
              onClick={() => navigate(-1)}
              title="Back"
              aria-label="Back"
            >
              <ArrowLeft size={15} />
            </button>

            <div
              className="docs-brand-left"
              onClick={() => navigate("/")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && navigate("/")}
              title="Vocodeai Home"
            >
              <span className="docs-brand-wordmark">VOCODEAI</span>
              <span className="docs-brand-pill">Docs</span>
            </div>
          </div>

          {/* Quick Search Bar */}
          <div className="docs-topbar-search">
            <Search size={14} className="docs-search-icon" />
            <input
              type="text"
              placeholder="Search guides, APIs, commands (e.g. cloud storage, voice)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="docs-search-input"
            />
            {searchQuery ? (
              <button className="docs-search-clear" onClick={() => setSearchQuery("")}>
                <X size={13} />
              </button>
            ) : (
              <kbd className="docs-search-kbd">âŒ˜K</kbd>
            )}
          </div>

          {/* Right Action Buttons */}
          <div className="docs-topbar-actions">


            <button
              className="docs-enter-cta-btn"
              onClick={handleEnterApp}
              title={accessToken ? "Dashboard" : "Log in / Sign up"}
              aria-label={accessToken ? "Go to Dashboard" : "Log in or Sign up"}
            >
              <User size={15} />
            </button>

            <button
              className="docs-mobile-menu-btn"
              onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
              aria-label="Toggle navigation"
            >
              {mobileSidebarOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </header>

      {/* =========================================================
         2. MAIN DOCUMENTATION THREE-COLUMN LAYOUT
         ========================================================= */}
      <div className="docs-body-layout">
        {/* Mobile Backdrop */}
        {mobileSidebarOpen && (
          <div
            className="docs-mobile-backdrop"
            onClick={() => setMobileSidebarOpen(false)}
          />
        )}

        {/* -------------------------------------------------------
           A. LEFT STICKY TOPIC NAVIGATION (Guide Tree)
           ------------------------------------------------------- */}
        <aside className={`docs-sidebar-nav ${mobileSidebarOpen ? "mobile-open" : ""}`}>
          <div className="docs-sidebar-header">
            <BookOpen size={15} className="docs-sidebar-icon" />
            <span>KNOWLEDGE BASE</span>
          </div>

          <div className="docs-sidebar-categories">
            {categories.map((cat) => {
              const items = (searchQuery ? filteredTopics : DOCS_TOPICS).filter(
                (s) => s.category === cat
              );
              if (items.length === 0) return null;

              return (
                <div key={cat} className="docs-category-group">
                  <span className="docs-category-title">{cat}</span>
                  <div className="docs-category-links">
                    {items.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeTopicId === item.id;
                      return (
                        <button
                          key={item.id}
                          className={`docs-nav-link ${isActive ? "active" : ""}`}
                          onClick={() => handleSelectTopic(item.id)}
                        >
                          <Icon size={14} className="docs-nav-icon" />
                          <span>{item.label}</span>
                          {isActive && <span className="active-indicator" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="docs-sidebar-footer">
            <div className="docs-footer-card">
              <Sparkles size={16} className="docs-card-glow-icon" />
              <div className="docs-card-text">
                <strong>Vocodeai Studio</strong>
                <p>Zero-setup cloud environment with voice pair programming.</p>
              </div>
            </div>
          </div>
        </aside>

        {/* -------------------------------------------------------
           B. CENTER ARTICLE VIEW (Current Active Document - Middle Scrolling Area)
           ------------------------------------------------------- */}
        <main
          className="docs-content-area"
          ref={mainContentRef}
          onScroll={handleContentScroll}
        >
          {/* Breadcrumbs */}
          <nav className="docs-breadcrumb" aria-label="Breadcrumb">
            <span className="crumb-item" onClick={() => navigate("/")}>Vocodeai</span>
            <ChevronRight size={13} className="crumb-sep" />
            <span className="crumb-item" onClick={() => handleSelectTopic("overview")}>Documentation</span>
            <ChevronRight size={13} className="crumb-sep" />
            <span className="crumb-item cat-label">{currentTopic.category}</span>
            <ChevronRight size={13} className="crumb-sep" />
            <span className="crumb-item active">{currentTopic.label}</span>
          </nav>

          {/* Article Header */}
          <div className="docs-active-header">
            <div className="docs-section-tag">
              <currentTopic.icon size={13} />
              <span>{currentTopic.category}</span>
            </div>
            <h1 className="docs-h1">{currentTopic.label}</h1>
            <div className="docs-meta-bar">
              <span className="meta-badge">{currentTopic.badge}</span>
              <span className="meta-dot">&bull;</span>
              <span>{currentTopic.readTime}</span>
              <span className="meta-dot">&bull;</span>
              <span>Zero Local Dependencies</span>
            </div>
          </div>

          {/* ================= RENDER DEDICATED TOPIC CONTENT ================= */}

          {/* TOPIC 1: OVERVIEW */}
          {activeTopicId === "overview" && (
            <div className="docs-topic-body animate-fade-in">
              <p className="docs-lead-text">
                Vocodeai is not just a Cloud IDE it is also a real-time <strong>collaborative development platform</strong> engineered for speed, teamwork, and hardware freedom.
                It unites multiplayer workspace collaboration, folder-based team chat, speech-to-code synthesis, persistent cloud storage, and zero-setup execution inside any modern web browser.
              </p>

              <div className="docs-glass-callout" id="core-philosophy">
                <div className="callout-indicator-bar" />
                <div>
                  <h4 className="callout-title">Core Philosophy: Zero Local Setup, Real-Time Team Collaboration</h4>
                  <p className="callout-desc">
                    Traditional editors isolate developers on local machines with complex setups.
                    Vocodeai provisions instant cloud micro-VMs, syncs edits live across teammates without refreshing, and embeds folder-scoped group chat right alongside your code in Monaco Editor and xterm.js.
                  </p>
                </div>
              </div>

              <div className="docs-subheading-anchor" id="autonomous-pair">
                <h2 className="docs-h2">Autonomous AI Pair Programmer</h2>
                <p className="docs-paragraph">
                  Unlike passive autocompletion plugins, Vocodeai acts as a full-fledged autonomous pair programmer. It can read entire repositories, create new microservices, refactor algorithms, and execute builds.
                </p>
              </div>

              <div className="docs-features-grid">
                <div className="docs-card">
                  <div className="docs-card-icon-wrap green">
                    <Sparkles size={20} />
                  </div>
                  <h3>Multi-File Scaffolding</h3>
                  <p>
                    Generates production-grade code across frontend, backend, and configuration files simultaneously with structured JSON actions.
                  </p>
                </div>

                <div className="docs-card" id="hardware-agnostic">
                  <div className="docs-card-icon-wrap coral">
                    <Globe size={20} />
                  </div>
                  <h3>Hardware Agnostic & Universal</h3>
                  <p>
                    Run full-scale development on Mac, Windows, Linux, iPads, Chromebooks, and smartphones with <strong>0 MB local storage footprint</strong>.
                  </p>
                </div>

                <div className="docs-card">
                  <div className="docs-card-icon-wrap blue">
                    <Mic size={20} />
                  </div>
                  <h3>Voice-Assisted Engineering</h3>
                  <p>
                    Speak natural language requests, dictate code, and control your cloud workspace completely hands-free with low-latency AI speech models.
                  </p>
                </div>

                <div className="docs-card" id="cloud-storage-preview">
                  <div className="docs-card-icon-wrap yellow">
                    <HardDrive size={20} />
                  </div>
                  <h3>Continuous Cloud Storage</h3>
                  <p>
                    Every keystroke is version-controlled and streamed to multi-region cloud databases. Never fear losing progress to a dead laptop battery.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TOPIC 2: QUICKSTART */}
          {activeTopicId === "quickstart" && (
            <div className="docs-topic-body animate-fade-in">
              <p className="docs-lead-text">
                Spin up your first cloud workspace in under 30 seconds with no command line installation required.
              </p>

              <div className="docs-steps-timeline">
                <div className="timeline-step" id="step-1-browser">
                  <div className="step-badge">1</div>
                  <div className="step-content">
                    <h3>Open Vocodeai in Any Browser</h3>
                    <p>
                      Navigate to the app URL on Chrome, Safari, Edge, or Firefox. No downloads, no Docker desktop daemon, and no license keys needed.
                    </p>
                  </div>
                </div>

                <div className="timeline-step" id="step-2-workspace">
                  <div className="step-badge">2</div>
                  <div className="step-content">
                    <h3>Create Workspace & Select Stack</h3>
                    <p>
                      From your <strong>Dashboard</strong>, click <code>+ Create Workspace</code>, choose a template (such as Python, Node.js, Web, Java, or C++), and name your workspace.
                    </p>
                  </div>
                </div>

                <div className="timeline-step" id="step-3-code">
                  <div className="step-badge">3</div>
                  <div className="step-content">
                    <h3>Speak or Code in Monaco Editor</h3>
                    <p>
                      Type directly or click the microphone icon to speak. The AI assistant scaffolds files, organizes directory trees, and auto-completes logic.
                    </p>
                  </div>
                </div>

                <div className="timeline-step" id="step-4-execute">
                  <div className="step-badge">4</div>
                  <div className="step-content">
                    <h3>Run in Cloud Container (<kbd>F5</kbd>)</h3>
                    <p>
                      Click the green <strong>Run</strong> button or press <kbd>F5</kbd> to compile and execute your code in an isolated cloud container with real-time logs.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TOPIC 2B: PC DOWNLOAD & DESKTOP APP */}
          {activeTopicId === "pc-download" && (
            <div className="docs-topic-body animate-fade-in">
              <p className="docs-lead-text">
                Prefer a dedicated native window? Download <strong>Vocodeai Desktop</strong> for Windows PC to run the full Cloud IDE, Monaco Editor, integrated terminal, and Voca AI voice companion as a standalone desktop app.
              </p>

              <div className="docs-subheading-anchor" id="pc-installer-download">
                <h2 className="docs-h2">Download Windows Installer</h2>
                <p className="docs-paragraph">
                  Click the <strong>Download for PC</strong> button in the top-right navigation bar on the home page, or download the latest Windows installer directly below:
                </p>
                <div style={{ marginTop: "0.9rem", marginBottom: "1.4rem" }}>
                  <a
                    href="https://github.com/Saksham706/Vocodeai-app/releases/download/v1.0.0/VocodeAI.Setup.1.0.0.exe"
                    rel="noopener noreferrer"
                    download
                    className="docs-enter-cta-btn"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      width: "auto",
                      padding: "0.65rem 1.2rem",
                      textDecoration: "none",
                      fontSize: "0.88rem",
                      fontWeight: 600,
                    }}
                  >
                    <Download size={15} />
                    <span>Download VocodeAI.Setup.1.0.0.exe (Windows)</span>
                  </a>
                </div>
              </div>

              <div className="docs-subheading-anchor" id="smartscreen-launch-steps">
                <h2 className="docs-h2">How to Launch the App (Windows SmartScreen)</h2>
                <p className="docs-paragraph">
                  Follow these steps after downloading the installer to launch Vocodeai Desktop on Windows:
                </p>
              </div>

              <div className="docs-steps-timeline">
                <div className="timeline-step">
                  <div className="step-badge">1</div>
                  <div className="step-content">
                    <h3>Open the Downloaded Installer</h3>
                    <p>
                      Go to your <code>Downloads</code> folder and double-click <code>VocodeAI.Setup.1.0.0.exe</code>.
                    </p>
                  </div>
                </div>

                <div className="timeline-step">
                  <div className="step-badge">2</div>
                  <div className="step-content">
                    <h3>Click &ldquo;More info&rdquo; on Windows SmartScreen</h3>
                    <p>
                      If Windows Defender SmartScreen displays a prompt saying <em>&ldquo;Windows protected your PC&rdquo;</em>, click the <strong>More info</strong> link.
                    </p>
                  </div>
                </div>

                <div className="timeline-step">
                  <div className="step-badge">3</div>
                  <div className="step-content">
                    <h3>Click &ldquo;Run anyway&rdquo; to Launch</h3>
                    <p>
                      Once expanded, click the <strong>Run anyway</strong> button at the bottom of the dialog to run the installer and launch Vocodeai Desktop.
                    </p>
                  </div>
                </div>
              </div>

              <div className="docs-glass-callout pro-tip" style={{ marginTop: "1.5rem" }}>
                <div className="callout-indicator-bar info" />
                <div>
                  <h4 className="callout-title">Why does Windows show &ldquo;Windows protected your PC&rdquo;?</h4>
                  <p className="callout-desc">
                    Newly published Windows desktop installers that do not yet carry an EV code-signing certificate trigger Windows SmartScreen by default. Clicking <strong>More info</strong> &rarr; <strong>Run anyway</strong> safely launches the official Vocodeai installer from our GitHub release.
                  </p>
                </div>
              </div>

              <div className="docs-subheading-anchor" id="pc-system-requirements" style={{ marginTop: "1.75rem" }}>
                <h2 className="docs-h2">System Requirements &amp; Notes</h2>
              </div>

              <div className="docs-table-wrapper">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Requirement</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>Operating System</strong></td>
                      <td>Windows 10 or Windows 11 (64-bit)</td>
                    </tr>
                    <tr>
                      <td><strong>Installer Package</strong></td>
                      <td><code>VocodeAI.Setup.1.0.0.exe</code> (NSIS Setup)</td>
                    </tr>
                    <tr>
                      <td><strong>Network</strong></td>
                      <td>Active internet connection for cloud workspaces, Docker sandboxes, and Voca AI</td>
                    </tr>
                    <tr>
                      <td><strong>Account Sync</strong></td>
                      <td>Sign in with your Vocodeai account to access all existing cloud projects seamlessly</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TOPIC 3: ZERO SETUP & ANY DEVICE */}
          {activeTopicId === "any-device" && (
            <div className="docs-topic-body animate-fade-in">
              <p className="docs-lead-text">
                Vocodeai was architected to eliminate hardware barriers. By executing all compilers, language servers, and AI reasoning inside remote cloud clusters, your device functions as a lightweight, zero-latency viewport.
              </p>

              <div className="docs-subheading-anchor" id="device-matrix">
                <h2 className="docs-h2">Device Capability Matrix</h2>
                <p className="docs-paragraph">
                  Whether using high-end workstations or budget tablets, you get the exact same compute horsepower:
                </p>
              </div>

              <div className="docs-table-wrapper">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Device Category</th>
                      <th>Supported Environment</th>
                      <th>Local RAM Usage</th>
                      <th>Ideal Developer Use Case</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>Mac, Windows & Linux</strong></td>
                      <td>Chrome, Safari, Brave, Firefox</td>
                      <td>~180 MB</td>
                      <td>Full desktop engineering without fan noise or battery drain.</td>
                    </tr>
                    <tr>
                      <td><strong>iPads & Android Tablets</strong></td>
                      <td>Safari / Mobile Chrome + Keyboard</td>
                      <td>~150 MB</td>
                      <td>Lightweight travel coding, algorithmic practice, and code review.</td>
                    </tr>
                    <tr>
                      <td><strong>Smartphones (iOS & Android)</strong></td>
                      <td>Mobile Safari, Chrome</td>
                      <td>~110 MB</td>
                      <td>Emergency on-call hotfixes, voice dictation, and PR reviews.</td>
                    </tr>
                    <tr>
                      <td><strong>Chromebooks & Budget PCs</strong></td>
                      <td>ChromeOS, Ubuntu, Windows 10/11</td>
                      <td>~160 MB</td>
                      <td>Heavy compilation and ML models on \$150 hardware with 0 MB disk burden.</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="docs-glass-callout pro-tip" id="zero-disk-footprint">
                <div className="callout-indicator-bar green" />
                <div>
                  <h4 className="callout-title">Why 0 MB Local Storage Matters</h4>
                  <p className="callout-desc">
                    Traditional development environments consume upwards of 20GB to 50GB of disk space for Node toolchains, Python virtual environments, and Docker caches.
                    With Vocodeai, your machine stores <strong>0 MB</strong> of project dependencies. Close your browser and your local drive remains completely clean.
                  </p>
                </div>
              </div>

              <div className="docs-subheading-anchor" id="browser-tech">
                <h2 className="docs-h2">In-Browser Execution Stack</h2>
                <p className="docs-paragraph">
                  Vocodeai achieves native desktop responsiveness by offloading heavy language servers to cloud workers, streaming Monaco Editor tokens over optimized WebSockets, and rendering live terminal output at 60fps via xterm.js.
                </p>
              </div>
            </div>
          )}

          {/* TOPIC 4: CLOUD STORAGE & PERSISTENCE */}
          {activeTopicId === "cloud-storage" && (
            <div className="docs-topic-body animate-fade-in">
              <p className="docs-lead-text">
                All files, directory trees, chat sessions, and terminal states are continuously synchronized to resilient cloud storage. You never need to worry about losing uncommitted work or manually pushing to Git before closing your machine.
              </p>

              <div className="docs-subheading-anchor" id="keystroke-sync">
                <h2 className="docs-h2">Continuous Keystroke Sync</h2>
                <p className="docs-paragraph">
                  Keystroke changes are debounced at 400ms intervals and streamed over secure WebSockets to MongoDB FileNodes. Even during browser tab crashes, your cursor position and uncommitted edits are instantly recovered.
                </p>
              </div>

              <div className="docs-features-grid">
                <div className="docs-card" id="recycle-bin">
                  <div className="docs-card-icon-wrap coral">
                    <ShieldCheck size={20} />
                  </div>
                  <h3>Soft-Delete Recycle Bin</h3>
                  <p>
                    Accidentally deleted a module? Files are moved to your workspace Recycle Bin where they can be restored with 1-click.
                  </p>
                </div>

                <div className="docs-card" id="session-handoff">
                  <div className="docs-card-icon-wrap blue">
                    <Layers size={20} />
                  </div>
                  <h3>Cross-Device Session Handoff</h3>
                  <p>
                    Start writing an algorithm on your desktop, shut the lid, and immediately open your tablet on the train to find your exact cursor position.
                  </p>
                </div>
              </div>

              <div className="docs-subheading-anchor" id="export-zip">
                <h2 className="docs-h2">One-Click Workspace Export</h2>
                <p className="docs-paragraph">
                  Need an offline bundle or GitHub push? From the workspace toolbar, click <code>Export ZIP</code> to download your entire project repository as a clean archive with all folders, dependencies, and dotfiles preserved.
                </p>
              </div>
            </div>
          )}

          {/* TOPIC 5: HOW AI ENGINE WORKS */}
          {activeTopicId === "ai-engine" && (
            <div className="docs-topic-body animate-fade-in">
              <p className="docs-lead-text">
                Vocodeai's pair programmer operates on an autonomous bidirectional action loop that directly interfaces with the virtual file system and execution runtime.
              </p>

              <div className="docs-subheading-anchor" id="execution-loop">
                <h2 className="docs-h2">Bidirectional Execution Loop</h2>
                <p className="docs-paragraph">
                  When you prompt Vocodeai, the system resolves your project AST, inspects active editor tabs, and dispatches structured actions:
                </p>
              </div>

              <div className="docs-workflow-flowchart">
                <div className="flow-step">
                  <div className="flow-circle">1</div>
                  <span>Voice / Text Prompt</span>
                </div>
                <div className="flow-connector">â†’</div>
                <div className="flow-step">
                  <div className="flow-circle">2</div>
                  <span>AST & Repo Context</span>
                </div>
                <div className="flow-connector">â†’</div>
                <div className="flow-step">
                  <div className="flow-circle">3</div>
                  <span>Action Protocol Engine</span>
                </div>
                <div className="flow-connector">â†’</div>
                <div className="flow-step highlight">
                  <div className="flow-circle">4</div>
                  <span>Multi-File CRUD Execution</span>
                </div>
                <div className="flow-connector">â†’</div>
                <div className="flow-step">
                  <div className="flow-circle">5</div>
                  <span>Live Container Run</span>
                </div>
              </div>

              <div className="docs-glass-callout info" id="action-protocol">
                <div className="callout-indicator-bar info" />
                <div>
                  <h4 className="callout-title">Structured Action Protocol</h4>
                  <p className="callout-desc">
                    Unlike traditional chatbots that merely output conversational text, Vocodeai emits structured JSON action payloads (such as <code>create_file</code>, <code>write_file</code>, <code>delete_file</code>, and <code>run_code</code>).
                    The server validates and applies these changes directly to the cloud filesystem, seamlessly updating your editor tabs.
                  </p>
                </div>
              </div>

              <div className="docs-subheading-anchor" id="file-tree-updates">
                <h2 className="docs-h2">Multi-File AST Context</h2>
                <p className="docs-paragraph">
                  Vocodeai traverses module imports, type definitions, and sibling files so that renaming a function in one file automatically updates references across your whole codebase.
                </p>
              </div>
            </div>
          )}

          {/* TOPIC 6: VOICE & VISION SUPPORT */}
          {activeTopicId === "voice-multimodal" && (
            <div className="docs-topic-body animate-fade-in">
              <p className="docs-lead-text">
                Vocodeai enables natural developer speech and visual debugging. You can attach terminal screenshots, mockups, or speak technical commands naturally.
              </p>

              <div className="docs-subheading-anchor" id="speech-engine">
                <h2 className="docs-h2">Voice Engine & Wake Commands</h2>
                <p className="docs-paragraph">
                  Click the microphone icon in the chat bar to dictate instructions. The audio pipeline cleans background noise, detects code syntax, and streams speech tokens to Gemini 2.5 with sub-200ms latency.
                </p>
              </div>

              <div className="docs-subheading-anchor" id="commands-cheatsheet">
                <h2 className="docs-h2">Spoken Commands Cheatsheet</h2>
              </div>

              <div className="docs-table-wrapper">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Spoken Voice Command</th>
                      <th>Automated Platform Action</th>
                      <th>Context Scope</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><code>"Create a REST API with Express and JWT"</code></td>
                      <td>Scaffolds <code>server.ts</code>, <code>auth.ts</code>, installs dependencies, and tests server.</td>
                      <td>New or existing workspace</td>
                    </tr>
                    <tr>
                      <td><code>"Fix compiler error on line 42"</code></td>
                      <td>Inspects stack trace, locates syntax or type bug, and replaces faulty block.</td>
                      <td>Active open file</td>
                    </tr>
                    <tr>
                      <td><code>"Write unit tests with Jest for this module"</code></td>
                      <td>Generates <code>module.test.ts</code> with 100% boundary test coverage.</td>
                      <td>Active file + exports</td>
                    </tr>
                    <tr>
                      <td><code>"Explain what this regex does step-by-step"</code></td>
                      <td>Analyzes token by token and displays formatted breakdown in AI chat.</td>
                      <td>Selected code block</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="docs-subheading-anchor" id="vision-debugging">
                <h2 className="docs-h2">Visual Bug & Screenshot Fixes</h2>
                <p className="docs-paragraph">
                  Paste or drag an error screenshot from your terminal, browser console, or Figma layout into the prompt box. The vision model extracts stack traces, pinpoints erroneous lines, and outputs a one-click diff.
                </p>
              </div>
            </div>
          )}

          {/* TOPIC 7: SYSTEM ARCHITECTURE */}
          {activeTopicId === "architecture" && (
            <div className="docs-topic-body animate-fade-in">
              <p className="docs-lead-text">
                Engineered with a high-concurrency microservices stack designed for zero latency and hardened sandbox isolation.
              </p>

              <div className="docs-arch-grid">
                <div className="arch-card" id="arch-frontend">
                  <div className="arch-header">
                    <Code2 size={18} className="arch-icon green" />
                    <h3>Frontend Viewport</h3>
                  </div>
                  <p>React 18 + Vite SPA paired with Monaco Editor (VS Code engine) and xterm.js for zero-lag terminal emulation.</p>
                  <div className="arch-tags">
                    <span>React 18</span>
                    <span>Monaco Editor</span>
                    <span>xterm.js</span>
                    <span>Vite</span>
                  </div>
                </div>

                <div className="arch-card" id="arch-gateway">
                  <div className="arch-header">
                    <Server size={18} className="arch-icon coral" />
                    <h3>WebSocket Gateway</h3>
                  </div>
                  <p>Node.js & Express orchestration server handling authentication, JWT tokens, file streaming, and pty terminal sockets.</p>
                  <div className="arch-tags">
                    <span>Express</span>
                    <span>WebSocket</span>
                    <span>node-pty</span>
                    <span>JWT Auth</span>
                  </div>
                </div>

                <div className="arch-card" id="arch-persistence">
                  <div className="arch-header">
                    <Database size={18} className="arch-icon blue" />
                    <h3>Persistence Layer</h3>
                  </div>
                  <p>MongoDB Atlas stores workspace metadata, hierarchical FileNodes, chats, and soft-delete archives with continuous sync.</p>
                  <div className="arch-tags">
                    <span>MongoDB Atlas</span>
                    <span>Mongoose</span>
                    <span>Recycle Bin</span>
                    <span>Redis Cache</span>
                  </div>
                </div>

                <div className="arch-card" id="arch-sandbox">
                  <div className="arch-header">
                    <Cpu size={18} className="arch-icon yellow" />
                    <h3>Cloud Container Sandboxes</h3>
                  </div>
                  <p>Isolated Docker containers with strict cgroups, memory caps, and automated idle container reaping for security.</p>
                  <div className="arch-tags">
                    <span>Dockerode</span>
                    <span>Alpine / Ubuntu</span>
                    <span>Sandbox Reaper</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TOPIC 7B: RUNTIME & VERSION MANAGER (MISE) */}
          {activeTopicId === "runtime-versions" && (
            <div className="docs-topic-body animate-fade-in">
              <p className="docs-lead-text">
                Switch Node.js, Python, Go, and Java versions per workspace in seconds using <strong>mise</strong> and <strong>SDKMAN!</strong>—either by asking Voco/AI Assistant or running CLI commands directly.
              </p>

              <div className="docs-subheading-anchor" id="mise-overview">
                <h2 className="docs-h2">What is mise in Vocodeai?</h2>
                <p className="docs-paragraph">
                  Every Vocodeai cloud workspace container comes preloaded with <strong>mise</strong> (polyglot version manager for Node.js, Python, Go, Rust, etc.) and <strong>SDKMAN!</strong> (for Java/JDK versions). Installed runtimes are stored in <code>/usr/local/mise</code> and automatically persisted to your workspace configuration.
                </p>

                <div className="docs-callout tip">
                  <Info size={18} />
                  <div>
                    <strong>Instant Terminal Sync:</strong> Whenever you switch a language version via Voco or the AI Assistant, your active terminal automatically restarts so <code>node -v</code>, <code>python3 --version</code>, or <code>java -version</code> reflects the new version right away.
                  </div>
                </div>
              </div>

              <div className="docs-subheading-anchor" id="change-version-ai">
                <h2 className="docs-h2">Change Versions via Voco &amp; AI Assistant</h2>
                <p className="docs-paragraph">
                  You don&apos;t need to memorize CLI flags—both <strong>Voco Voice AI</strong> and the <strong>Vocodeai Assistant</strong> support natural-language version switching:
                </p>

                <div className="docs-table-wrapper">
                  <table className="docs-table">
                    <thead>
                      <tr>
                        <th>Language / Tool</th>
                        <th>Voice or AI Assistant Prompt</th>
                        <th>Installed Runtime</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td><strong>Node.js</strong></td>
                        <td><code>&quot;Install node 17&quot;</code> or <code>&quot;Switch node version to 18&quot;</code></td>
                        <td><code>node@17</code> / <code>node@18</code> via <code>mise</code></td>
                      </tr>
                      <tr>
                        <td><strong>Python</strong></td>
                        <td><code>&quot;Change python to 3.11&quot;</code> or <code>&quot;Install python 3.12&quot;</code></td>
                        <td><code>python@3.11</code> / <code>python@3.12</code> via <code>mise</code></td>
                      </tr>
                      <tr>
                        <td><strong>Java (JDK)</strong></td>
                        <td><code>&quot;Use java 21&quot;</code> or <code>&quot;Switch java version to 17&quot;</code></td>
                        <td>Temurin JDK <code>21</code> / <code>17</code> via <code>SDKMAN!</code></td>
                      </tr>
                      <tr>
                        <td><strong>Go</strong></td>
                        <td><code>&quot;Install go 1.22&quot;</code> or <code>&quot;Set go version to 1.21&quot;</code></td>
                        <td><code>go@1.22</code> / <code>go@1.21</code> via <code>mise</code></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="docs-subheading-anchor" id="change-version-cli">
                <h2 className="docs-h2">Change Versions via Terminal (CLI)</h2>
                <p className="docs-paragraph">
                  Prefer the terminal? Run <code>mise</code> or <code>sdk</code> directly inside your workspace bash terminal:
                </p>

                <div className="docs-code-container">
                  <div className="code-top-header">
                    <div className="code-title-group">
                      <span className="code-method-badge post">BASH</span>
                      <span className="code-endpoint">mise &amp; SDKMAN! CLI Examples</span>
                    </div>
                    <button
                      className="code-copy-btn"
                      onClick={() =>
                        handleCopyCode(
                          "mise-cli",
                          `# 1. Switch Node.js to v17 globally in this container\nmise use -g node@17\nmise reshim\nnode -v   # v17.9.1\n\n# 2. Switch Python to 3.11\nmise use -g python@3.11\npython3 --version\n\n# 3. Switch Go to 1.22\nmise use -g go@1.22\ngo version\n\n# 4. List all installed mise runtimes\nmise ls\n\n# 5. Switch Java JDK version via SDKMAN!\nsdk install java 21.0.5-tem\nsdk default java 21.0.5-tem\njava -version`
                        )
                      }
                    >
                      {copiedId === "mise-cli" ? (
                        <>
                          <Check size={14} className="copied-check" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy size={14} />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="docs-pre-code">
                    <code>{`# 1. Switch Node.js to v17 globally in this container
mise use -g node@17
mise reshim
node -v   # v17.9.1

# 2. Switch Python to 3.11
mise use -g python@3.11
python3 --version

# 3. Switch Go to 1.22
mise use -g go@1.22
go version

# 4. List all installed mise runtimes
mise ls

# 5. Switch Java JDK version via SDKMAN!
sdk install java 21.0.5-tem
sdk default java 21.0.5-tem
java -version`}</code>
                  </pre>
                </div>
              </div>

              <div className="docs-subheading-anchor" id="api-runtime-example">
                <h2 className="docs-h2">REST API &amp; Code Examples</h2>
                <p className="docs-paragraph">
                  You can also install or switch a workspace runtime programmatically using the Vocodeai Runtimes API:
                </p>

                <div className="docs-code-container">
                  <div className="code-top-header">
                    <div className="code-title-group">
                      <span className="code-method-badge post">POST</span>
                      <span className="code-endpoint">/api/runtimes/:workspaceId/install</span>
                    </div>
                    <button
                      className="code-copy-btn"
                      onClick={() =>
                        handleCopyCode(
                          "runtime-api",
                          `const res = await fetch("https://api.vocode.ai/api/runtimes/6ae2e83a3e419acbb9a26a49/install", {\n  method: "POST",\n  headers: {\n    "Content-Type": "application/json",\n    Authorization: \`Bearer \${token}\`\n  },\n  body: JSON.stringify({\n    tool: "node",\n    version: "17"\n  })\n});\n\nconst data = await res.json();\nconsole.log(data.runtimes, data.output);`
                        )
                      }
                    >
                      {copiedId === "runtime-api" ? (
                        <>
                          <Check size={14} className="copied-check" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy size={14} />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="docs-pre-code">
                    <code>{`const res = await fetch("https://api.vocode.ai/api/runtimes/6ae2e83a3e419acbb9a26a49/install", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: \`Bearer \${token}\`
  },
  body: JSON.stringify({
    tool: "node",
    version: "17"
  })
});

const data = await res.json();
console.log(data.runtimes, data.output);`}</code>
                  </pre>
                </div>
              </div>
            </div>
          )}

          {/* TOPIC 8: CODE & API REFERENCE */}
          {activeTopicId === "api-reference" && (
            <div className="docs-topic-body animate-fade-in">
              <p className="docs-lead-text">
                Key endpoints for programmatically executing AI tasks or streaming live HTML preview sessions.
              </p>

              <div className="docs-subheading-anchor" id="api-ai-endpoint">
                <h2 className="docs-h2">POST /api/ai Execution</h2>
                <p className="docs-paragraph">
                  Sign in to Vocodeai with the Google account you want to use and connect a Google Cloud project. Requests use that Google authorization and Gemini project quota; no separate model API key is accepted. Google OAuth credentials stay on the server and refresh automatically.
                </p>
              </div>

              {/* Language Switcher on Code Block */}
              <div className="docs-code-container" id="api-multilang-examples">
                <div className="code-top-header">
                  <div className="code-title-group">
                    <span className="code-method-badge post">POST</span>
                    <span className="code-endpoint">/api/ai</span>
                  </div>

                  <div className="code-lang-selector">
                    <button
                      className={`lang-tab-btn ${activeApiLang === "javascript" ? "active" : ""}`}
                      onClick={() => setActiveApiLang("javascript")}
                    >
                      JavaScript
                    </button>
                    <button
                      className={`lang-tab-btn ${activeApiLang === "python" ? "active" : ""}`}
                      onClick={() => setActiveApiLang("python")}
                    >
                      Python
                    </button>
                    <button
                      className={`lang-tab-btn ${activeApiLang === "curl" ? "active" : ""}`}
                      onClick={() => setActiveApiLang("curl")}
                    >
                      cURL
                    </button>
                  </div>

                  <button
                    className="code-copy-btn"
                    onClick={() => {
                      const snippet =
                        activeApiLang === "javascript"
                          ? `const res = await fetch("https://api.vocode.ai/api/ai", {\n  method: "POST",\n  headers: {\n    "Content-Type": "application/json",\n    Authorization: \`Bearer \${token}\`\n  },\n  body: JSON.stringify({\n    message: "Create a binary search function",\n    workspaceId: "6ae2e83a...",\n    activeFile: "Search.java",\n    provider: "gemini",\n    model: "gemini-3.8-flash",\n    authMethod: "google",\n    projectId: "my-gemini-project"\n  })\n});\nconst data = await res.json();`
                          : activeApiLang === "python"
                            ? `import httpx\n\nres = httpx.post(\n    "https://api.vocode.ai/api/ai",\n    headers={"Authorization": f"Bearer {token}"},\n    json={\n        "message": "Create a binary search function",\n        "workspaceId": "6ae2e83a...",\n        "activeFile": "Search.java",\n        "provider": "gemini",\n        "model": "gemini-3.8-flash",\n        "authMethod": "google",\n        "projectId": "my-gemini-project"\n    }\n)\ndata = res.json()`
                            : `curl -X POST https://api.vocode.ai/api/ai \\\n  -H "Authorization: Bearer $TOKEN" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "message": "Create a binary search function",\n    "workspaceId": "6ae2e83a...",\n    "activeFile": "Search.java",\n    "provider": "gemini",\n    "model": "gemini-3.8-flash",\n    "authMethod": "google",\n    "projectId": "my-gemini-project"\n  }'`;
                      handleCopyCode("api-code", snippet);
                    }}
                  >
                    {copiedId === "api-code" ? (
                      <>
                        <Check size={14} className="copied-check" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy size={14} />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <pre className="docs-pre-code">
                  {activeApiLang === "javascript" && (
                    <code>{`// Connect Google Gemini in Vocodeai first, then use your Vocodeai access token.
const res = await fetch("https://api.vocode.ai/api/ai", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: \`Bearer \${token}\`
  },
  body: JSON.stringify({
    message: "Create a binary search function",
    workspaceId: "6ae2e83a3e419acbb9a26a49",
    activeFile: "Search.java",
    attachments: [],
    provider: "gemini",
    model: "gemini-3.8-flash",
    authMethod: "google",
    projectId: "my-gemini-project"
  })
});

const data = await res.json();
console.log("Actions executed:", data.ai?.actions);`}</code>
                  )}

                  {activeApiLang === "python" && (
                    <code>{`# Connect Google Gemini in Vocodeai first and use your Vocodeai access token.
import httpx

res = httpx.post(
    "https://api.vocode.ai/api/ai",
    headers={"Authorization": f"Bearer {token}"},
    json={
        "message": "Create a binary search function",
        "workspaceId": "6ae2e83a3e419acbb9a26a49",
        "activeFile": "Search.java",
        "attachments": [],
        "provider": "gemini",
        "model": "gemini-3.8-flash",
        "authMethod": "google",
        "projectId": "my-gemini-project"
    }
)

data = res.json()
print("Actions executed:", data.get("ai", {}).get("actions"))`}</code>
                  )}

                  {activeApiLang === "curl" && (
                    <code>{`# Connect Google Gemini in Vocodeai first and use your Vocodeai access token.
curl -X POST https://api.vocode.ai/api/ai \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "message": "Create a binary search function",
    "workspaceId": "6ae2e83a3e419acbb9a26a49",
    "activeFile": "Search.java",
    "attachments": [],
    "provider": "gemini",
    "model": "gemini-3.8-flash",
    "authMethod": "google",
    "projectId": "my-gemini-project"
  }'`}</code>
                  )}
                </pre>
              </div>

              <div className="docs-subheading-anchor" id="api-preview-routes">
                <h2 className="docs-h2">GET /preview Live URLs</h2>
                <p className="docs-paragraph">
                  Any static web project can be previewed live at:
                </p>
                <div className="docs-url-pill">
                  <code>https://api.vocode.ai/preview/:userId/:workspaceId/index.html</code>
                </div>
              </div>
            </div>
          )}

          {/* TOPIC 9: KEYBOARD SHORTCUTS */}
          {activeTopicId === "shortcuts" && (
            <div className="docs-topic-body animate-fade-in">
              <p className="docs-lead-text">
                Fly through your code editor and terminal with native desktop-grade key combinations.
              </p>

              <div className="docs-subheading-anchor" id="shortcuts-global">
                <h2 className="docs-h2">Global IDE Hotkeys</h2>
              </div>

              <div className="docs-table-wrapper">
                <table className="docs-table">
                  <thead>
                    <tr>
                      <th>Shortcut</th>
                      <th>Action</th>
                      <th>Scope</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><kbd>F5</kbd></td>
                      <td>Run active code file in Docker container</td>
                      <td>Global IDE</td>
                    </tr>
                    <tr id="shortcuts-editor">
                      <td><kbd>Alt</kbd> + <kbd>P</kbd></td>
                      <td>Open Live HTML Preview in new browser tab</td>
                      <td>Code Editor</td>
                    </tr>
                    <tr>
                      <td><kbd>Ctrl</kbd> + <kbd>S</kbd> / <kbd>âŒ˜</kbd> + <kbd>S</kbd></td>
                      <td>Force sync current file to database and disk</td>
                      <td>Code Editor</td>
                    </tr>
                    <tr>
                      <td><kbd>Ctrl</kbd> + <kbd>K</kbd> / <kbd>âŒ˜</kbd> + <kbd>K</kbd></td>
                      <td>Focus Search bar in Workspace & Dashboard</td>
                      <td>Global</td>
                    </tr>
                    <tr id="shortcuts-terminal">
                      <td><kbd>Ctrl</kbd> + <kbd>`</kbd></td>
                      <td>Toggle Cloud Terminal drawer</td>
                      <td>Global IDE</td>
                    </tr>
                    <tr>
                      <td><kbd>Right Click</kbd></td>
                      <td>Show Live Preview & Monaco editing actions</td>
                      <td>Code Editor</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TOPIC 10: BEST PRACTICES */}
          {activeTopicId === "best-practices" && (
            <div className="docs-topic-body animate-fade-in">
              <p className="docs-lead-text">
                Guidelines to maximize productivity, avoid common pitfalls, and leverage AI pair programming effectively.
              </p>

              <div className="docs-tips-list">
                <div className="tip-box green" id="prompt-targeting">
                  <div className="tip-icon-col">
                    <Lightbulb size={20} />
                  </div>
                  <div className="tip-body">
                    <h4>Target Filenames in Spoken Prompts</h4>
                    <p>
                      When speaking or typing prompts, mention the specific target file (e.g., <code>"write a quicksort function in Sort.java"</code>).
                      This directs Vocodeai to edit the exact file in place rather than generating unnecessary new modules.
                    </p>
                  </div>
                </div>

                <div className="tip-box coral" id="recycle-recovery">
                  <div className="tip-icon-col">
                    <AlertTriangle size={20} />
                  </div>
                  <div className="tip-body">
                    <h4>Recycle Bin File Recovery</h4>
                    <p>
                      Deleted files and directories are never wiped immediately; they are safely stored in your <strong>Recycle Bin</strong>.
                      You can restore complete folder structures with a single click.
                    </p>
                  </div>
                </div>

                <div className="tip-box blue" id="stacktrace-screenshots">
                  <div className="tip-icon-col">
                    <Info size={20} />
                  </div>
                  <div className="tip-body">
                    <h4>Attach Screenshots for Instant Stack Trace Fixes</h4>
                    <p>
                      Instead of copying hundreds of lines of stack traces from terminal or browser consoles, drag or paste the screenshot directly into the chat.
                      The multimodal vision model pinpoints line numbers and generates direct patches.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TOPIC: REAL-TIME COLLABORATION */}
          {activeTopicId === "collaboration" && (
            <div className="docs-topic-body animate-fade-in">
              <p className="docs-lead-text">
                Vocodeai goes beyond a solo Cloud IDE it is a <strong>multiplayer collaborative platform</strong> where teams code together in real time, see which files teammates are editing, and discuss code inside folder-scoped group chats.
              </p>

              <div className="docs-glass-callout" id="collab-platform">
                <div className="callout-indicator-bar" />
                <div>
                  <h4 className="callout-title">Built for Multiplayer Cloud Engineering</h4>
                  <p className="callout-desc">
                    Every workspace supports instant team collaboration over secure WebSockets. Share an invitation code or invite teammates by email, edit files simultaneously with zero page refreshes, and organize discussions by workspace folder.
                  </p>
                </div>
              </div>

              <div className="docs-subheading-anchor" id="collab-invites">
                <h2 className="docs-h2">Invite Codes, Email Invites & Role Access</h2>
                <p className="docs-paragraph">
                  Workspace owners can invite teammates from the <strong>Collaborate â†’ Team</strong> sidebar panel using either their email address (with a Pending/Accept workflow on their Dashboard) or an 8-character <strong>Workspace Invite Code</strong>. Teammates can click <strong>Invite Code</strong> in the Dashboard header to enter a code and join immediately.
                </p>
                <div className="docs-features-grid">
                  <div className="docs-card">
                    <div className="docs-card-icon-wrap green">
                      <KeyRound size={20} />
                    </div>
                    <h3>One-Click Invite Codes</h3>
                    <p>
                      Generate, copy, or regenerate short invite codes without exposing internal URLs.
                    </p>
                  </div>
                  <div className="docs-card">
                    <div className="docs-card-icon-wrap blue">
                      <Users size={20} />
                    </div>
                    <h3>Editor & Viewer Roles</h3>
                    <p>
                      Grant full file creation and editing rights (<strong>Editor</strong>) or read-only review access (<strong>Viewer</strong>).
                    </p>
                  </div>
                </div>
              </div>

              <div className="docs-subheading-anchor" id="collab-presence">
                <h2 className="docs-h2">Live Sync & Active-File Presence</h2>
                <p className="docs-paragraph">
                  All changes code edits, new files, folder renames, and member updates sync across connected teammates in real time without refreshing the browser. The File Explorer displays live collaborator initials badges next to any file a teammate currently has open, and clicking a teammate&apos;s status in the Team tab jumps straight to their active file.
                </p>
              </div>

              <div className="docs-subheading-anchor" id="collab-folder-chat">
                <h2 className="docs-h2">Folder-Based Group Chat & Rich Attachments</h2>
                <p className="docs-paragraph">
                  Every workspace automatically creates group chat channels for <code>#general</code> (workspace root) and each folder in your project (e.g., <code>#src</code>, <code>#backend</code>). Use <strong>Sync Active</strong> to jump to the channel matching your current file&apos;s folder, and share <strong>images, files, entire folders, or clickable active-file references</strong> directly in chat.
                </p>
                <div className="docs-card" style={{ marginTop: 12 }}>
                  <div className="docs-card-icon-wrap green">
                    <MessageSquare size={20} />
                  </div>
                  <h3>Context-Aware Engineering Discussions</h3>
                  <p>
                    Keep frontend, backend, and design conversations cleanly separated by workspace folder with live typing indicators and instant media/file sharing.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Page Feedback & Navigation Buttons */}
          <div className="docs-feedback-card">
            <div className="feedback-text-col">
              <strong>Was this documentation helpful?</strong>
              <p>Your feedback helps our team improve the Vocodeai experience.</p>
            </div>
            <div className="feedback-buttons-row">
              <button
                className={`feedback-btn ${feedbackGiven === "yes" ? "active" : ""}`}
                onClick={() => setFeedbackGiven("yes")}
              >
                <ThumbsUp size={14} />
                <span>Yes</span>
              </button>
              <button
                className={`feedback-btn ${feedbackGiven === "no" ? "active" : ""}`}
                onClick={() => setFeedbackGiven("no")}
              >
                <ThumbsDown size={14} />
                <span>No</span>
              </button>
            </div>
          </div>

          {/* Prev / Next Pagination (Topic to Topic) */}
          <div className="docs-pagination-row">
            {prevTopic ? (
              <button className="pag-btn prev" onClick={() => handleSelectTopic(prevTopic.id)}>
                <span className="pag-dir">â† Previous Topic</span>
                <span className="pag-title">{prevTopic.label}</span>
              </button>
            ) : <div />}

            {nextTopic && (
              <button className="pag-btn next" onClick={() => handleSelectTopic(nextTopic.id)}>
                <span className="pag-dir">Next Topic â†’</span>
                <span className="pag-title">{nextTopic.label}</span>
              </button>
            )}
          </div>

          {/* Documentation Footer */}
          <footer className="docs-article-footer">
            <div className="docs-footer-row">
              <div>
                <h4>Ready to start building?</h4>
                <p>Launch your cloud workspace with integrated AI assistance now.</p>
              </div>
              <button className="docs-enter-cta-btn" onClick={handleEnterApp}>
                <span>Get Started with Vocodeai</span>
                <ArrowRight size={15} />
              </button>
            </div>
            <div className="docs-footer-bottom">
              <span>Â© {new Date().getFullYear()} Vocodeai Inc. All rights reserved.</span>
              <div className="docs-footer-links">
                <a href="/">Home</a>
                <a href="/docs">Docs</a>
                <a href="/login">Sign In</a>
              </div>
            </div>
          </footer>
        </main>

        {/* -------------------------------------------------------
           C. RIGHT STICKY "ON THIS PAGE" (Current Topic Subheadings)
           ------------------------------------------------------- */}
        <aside className="docs-toc-sidebar">
          <div className="toc-sticky-container">
            <div className="toc-header">
              <Hash size={14} className="toc-header-icon" />
              <span>ON THIS PAGE</span>
            </div>

            {/* List ONLY the sub-sections of the CURRENT active topic */}
            <nav className="toc-links-list">
              {currentTopic.subheadings && currentTopic.subheadings.length > 0 ? (
                currentTopic.subheadings.map((sub) => (
                  <button
                    key={sub.id}
                    className={`toc-link-item ${activeSubheadingId === sub.id ? "active" : ""}`}
                    onClick={() => handleScrollToSubheading(sub.id)}
                  >
                    <span className="toc-bullet">&bull;</span>
                    <span>{sub.label}</span>
                  </button>
                ))
              ) : (
                <span className="toc-empty-msg">Section overview</span>
              )}
            </nav>

            {/* Quick Actions & Community Box */}
            <div className="toc-community-box">
              <span className="community-title">Quick Actions</span>
              <button className="toc-action-pill-btn" onClick={handleSharePage}>
                {pageShareCopied ? (
                  <>
                    <CheckCircle2 size={13} className="text-emerald" />
                    <span>Link Copied!</span>
                  </>
                ) : (
                  <>
                    <Share2 size={13} />
                    <span>Share This Guide</span>
                  </>
                )}
              </button>

              <button className="toc-action-pill-btn" onClick={handleEnterApp}>
                <Zap size={13} />
                <span>Launch Cloud Studio</span>
              </button>

              <div className="toc-divider" />
              <span className="community-sub">Need help?</span>
              <a
                href="mailto:supportvocodeai@gmail.com"
                className="toc-community-link"
              >
                <span>Contact Engineering</span>
                <ExternalLink size={12} />
              </a>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
