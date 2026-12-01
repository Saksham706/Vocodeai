import React, { useState, useEffect } from "react";
import {
  Files,
  Search,
  GitBranch,
  Play,
  Grid2X2,
  Settings,
  Bot,
  Users,
} from "lucide-react";
import AntigravityLogo from "../common/AntigravityLogo";
import "../../styles/activitybar.css";

export default function ActivityBar({
  activeTab = "explorer",
  setActiveTab,
  isExplorerOpen,
  toggleExplorer,
  showAI = false,
  toggleAI,
  onOpenSettings,
  onRun,
  isSettingsOpen = false,
  gitChangesCount = 0,
  collabUnreadCount = 0,
}) {
  const [isAntigravityInstalled, setIsAntigravityInstalled] = useState(() => {
    try {
      const saved = localStorage.getItem("vocode_installed_extensions");
      if (saved) {
        const list = JSON.parse(saved);
        return list.includes("google.google-antigravity");
      }
    } catch {}
    return false;
  });

  useEffect(() => {
    const handleInstalled = (e) => {
      if (e.detail?.extensionId === "google.google-antigravity" || e.detail?.extension?.id === "google.google-antigravity") {
        setIsAntigravityInstalled(true);
      }
    };
    const handleUninstalled = (e) => {
      if (e.detail?.extensionId === "google.google-antigravity" || e.detail?.extension?.id === "google.google-antigravity") {
        setIsAntigravityInstalled(false);
      }
    };
    window.addEventListener("vocode-extension-installed", handleInstalled);
    window.addEventListener("vocode-extension-uninstalled", handleUninstalled);
    return () => {
      window.removeEventListener("vocode-extension-installed", handleInstalled);
      window.removeEventListener("vocode-extension-uninstalled", handleUninstalled);
    };
  }, []);
  const handleItemClick = (id) => {
    if (id === activeTab && isExplorerOpen) {
      // Toggle sidebar off if already active
      toggleExplorer();
    } else {
      if (!isExplorerOpen) toggleExplorer();
      setActiveTab(id);
      if (id === "run" && onRun) {
        onRun();
      }
    }
  };

  return (
    <div className="ide-activity-bar" aria-label="Activity Bar">
      {/* Top action icons */}
      <div className="activity-bar-top">
        {/* 1. Files / Explorer */}
        <button
          className={`activity-bar-btn ${
            activeTab === "explorer" && isExplorerOpen ? "active" : ""
          }`}
          onClick={() => handleItemClick("explorer")}
          title="Explorer (Ctrl+Shift+E)"
          aria-label="Explorer"
        >
          <Files size={20} strokeWidth={1.8} />
        </button>

        {/* 2. Search */}
        <button
          className={`activity-bar-btn ${activeTab === "search" && isExplorerOpen ? "active" : ""}`}
          onClick={() => handleItemClick("search")}
          title="Search (Ctrl+Shift+F)"
          aria-label="Search"
        >
          <Search size={20} strokeWidth={1.8} />
        </button>

        {/* 3. Source Control */}
        <button
          className={`activity-bar-btn ${activeTab === "git" && isExplorerOpen ? "active" : ""}`}
          onClick={() => handleItemClick("git")}
          title="Source Control (Ctrl+Shift+G)"
          aria-label="Source Control"
        >
          <GitBranch size={20} strokeWidth={1.8} />
          {gitChangesCount > 0 && (
            <span className="activity-bar-badge" title={`${gitChangesCount} pending changes`}>
              {gitChangesCount > 99 ? "99+" : gitChangesCount}
            </span>
          )}
        </button>

        {/* 4. Run and Debug */}
        <button
          className={`activity-bar-btn ${(activeTab === "debug" || activeTab === "run") && isExplorerOpen ? "active" : ""}`}
          onClick={() => handleItemClick("debug")}
          title="Run and Debug (Ctrl+Shift+D)"
          aria-label="Run and Debug"
        >
          <Play size={20} strokeWidth={1.8} />
        </button>

        {/* 5. Extensions */}
        <button
          className={`activity-bar-btn ${activeTab === "extensions" && isExplorerOpen ? "active" : ""}`}
          onClick={() => handleItemClick("extensions")}
          title="Extensions (Ctrl+Shift+X)"
          aria-label="Extensions"
        >
          <Grid2X2 size={20} strokeWidth={1.8} />
        </button>

        {/* 6. Collaborate & Folder Group Chat */}
        <button
          className={`activity-bar-btn ${activeTab === "collab" && isExplorerOpen ? "active" : ""}`}
          onClick={() => handleItemClick("collab")}
          title="Collaborate & Folder Chat"
          aria-label="Collaborate & Folder Chat"
        >
          <Users size={20} strokeWidth={1.8} />
          {collabUnreadCount > 0 && (
            <span className="activity-bar-badge" title={`${collabUnreadCount} unread messages`}>
              {collabUnreadCount > 99 ? "99+" : collabUnreadCount}
            </span>
          )}
        </button>

        {/* 6. Antigravity / AI Assistant Tab */}
        <button
          className={`activity-bar-btn ${
            (isAntigravityInstalled && activeTab === "antigravity" && isExplorerOpen) || (!isAntigravityInstalled && showAI)
              ? "active"
              : ""
          }`}
          onClick={() => {
            if (isAntigravityInstalled) {
              handleItemClick("antigravity");
            } else {
              toggleAI?.();
            }
          }}
          title="VocodeAI Assistant (Ctrl+Alt+A)"
          aria-label="VocodeAI Assistant"
        >
          <AntigravityLogo size={22} glow={true} />
        </button>
      </div>

      {/* Bottom pinned settings icon */}
      <div className="activity-bar-bottom">
        <button
          className={`activity-bar-btn ${isSettingsOpen ? "active" : ""}`}
          onClick={onOpenSettings}
          title="Settings (Ctrl+,)"
          aria-label="Settings"
        >
          <Settings size={20} strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}
