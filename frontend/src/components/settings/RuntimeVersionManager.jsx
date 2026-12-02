import React, { useState, useEffect, useCallback } from "react";
import { Cpu, Download, Check, RefreshCw, Terminal } from "lucide-react";
import {
  getWorkspaceRuntimes,
  installWorkspaceRuntime,
  getWorkspacePythonPackages,
  installWorkspacePythonPackages,
} from "../../services/runtimeApi";

const PRESETS = [
  {
    tool: "node",
    label: "Node.js (mise)",
    versions: ["18", "20", "22", "23"],
    manager: "mise",
  },
  {
    tool: "java",
    label: "Java / JDK (SDKMAN!)",
    versions: ["8", "11", "17", "21"],
    manager: "sdkman",
  },
  {
    tool: "python",
    label: "Python (mise)",
    versions: ["3.10", "3.11", "3.12", "3.13"],
    manager: "mise",
  },
  {
    tool: "go",
    label: "Go (mise)",
    versions: ["1.21", "1.22", "1.23"],
    manager: "mise",
  },
];

export default function RuntimeVersionManager({ workspaceId }) {
  const [runtimes, setRuntimes] = useState({ node: "20", java: "17", python: "system", go: "" });
  const [detected, setDetected] = useState({});
  const [installingKey, setInstallingKey] = useState(null);
  const [customTool, setCustomTool] = useState("");
  const [customVersion, setCustomVersion] = useState("");
  const [pythonPkgInput, setPythonPkgInput] = useState("");
  const [pythonReqs, setPythonReqs] = useState([]);
  const [installingPip, setInstallingPip] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);

  const loadRuntimes = useCallback(async () => {
    if (!workspaceId) return;
    try {
      const data = await getWorkspaceRuntimes(workspaceId);
      if (data.runtimes) setRuntimes(data.runtimes);
      if (data.detected) setDetected(data.detected);
    } catch {}
    try {
      const pyData = await getWorkspacePythonPackages(workspaceId);
      if (Array.isArray(pyData.requirements)) setPythonReqs(pyData.requirements);
    } catch {}
  }, [workspaceId]);

  useEffect(() => {
    loadRuntimes();
  }, [loadRuntimes]);

  if (!workspaceId) {
    return (
      <div className="setting-card" style={{ marginBottom: 16 }}>
        <div className="setting-card-header">
          <div className="setting-title-wrapper">
            <label className="setting-label">Runtime Version Manager (mise + SDKMAN!)</label>
            <p className="setting-desc">
              Open a workspace to install and switch Node.js, Java, Python, Go, or other language versions.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const handleInstall = async (tool, version, manager) => {
    if (!tool || !version || installingKey) return;
    setInstallingKey(`${tool}@${version}`);
    setStatusMsg({ type: "info", text: `Installing ${tool} ${version} via ${manager === "sdkman" ? "SDKMAN!" : "mise"}...` });
    try {
      const res = await installWorkspaceRuntime(workspaceId, { tool, version, manager });
      if (res.runtimes) setRuntimes(res.runtimes);
      setStatusMsg({ type: "success", text: `${tool} ${version} is now active in this workspace.` });
      loadRuntimes();
    } catch (err) {
      setStatusMsg({
        type: "error",
        text: err?.response?.data?.error || `Failed to install ${tool} ${version}.`,
      });
    } finally {
      setInstallingKey(null);
    }
  };

  return (
    <div className="setting-card" style={{ marginBottom: 18 }}>
      <div className="setting-card-header" style={{ marginBottom: 12 }}>
        <div className="setting-title-wrapper">
          <label className="setting-label" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Cpu size={15} color="#2dd4bf" />
            <span>Language & Runtime Versions (mise + SDKMAN!)</span>
          </label>
          <p className="setting-desc">
            Switch Node.js, Java, Python, Go, or any runtime version for this workspace container.
          </p>
        </div>
        <button
          type="button"
          className="settings-reset-btn"
          onClick={loadRuntimes}
          title="Refresh detected versions"
        >
          <RefreshCw size={13} />
          <span>Refresh</span>
        </button>
      </div>

      {statusMsg && (
        <div
          style={{
            marginBottom: 12,
            padding: "8px 12px",
            borderRadius: 8,
            fontSize: 12,
            background:
              statusMsg.type === "error"
                ? "rgba(239, 68, 68, 0.12)"
                : statusMsg.type === "success"
                ? "rgba(16, 185, 129, 0.12)"
                : "rgba(45, 212, 191, 0.1)",
            border: `1px solid ${
              statusMsg.type === "error"
                ? "rgba(239, 68, 68, 0.3)"
                : "rgba(45, 212, 191, 0.3)"
            }`,
            color: statusMsg.type === "error" ? "#fca5a5" : "#5eead4",
          }}
        >
          {statusMsg.text}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
        {PRESETS.map((preset) => {
          const activeVer = runtimes[preset.tool];
          return (
            <div
              key={preset.tool}
              style={{
                padding: "10px 12px",
                borderRadius: 8,
                background: "rgba(255, 255, 255, 0.03)",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>{preset.label}</span>
                {detected[preset.tool] && detected[preset.tool] !== "none" && (
                  <span style={{ fontSize: 10.5, color: "#94a3b8", fontFamily: "monospace" }}>
                    {detected[preset.tool].slice(0, 20)}
                  </span>
                )}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {preset.versions.map((ver) => {
                  const isActive = String(activeVer) === ver;
                  const isBusy = installingKey === `${preset.tool}@${ver}`;
                  return (
                    <button
                      key={ver}
                      type="button"
                      disabled={Boolean(installingKey)}
                      onClick={() => handleInstall(preset.tool, ver, preset.manager)}
                      style={{
                        padding: "4px 9px",
                        borderRadius: 6,
                        fontSize: 11.5,
                        fontWeight: 600,
                        cursor: installingKey ? "wait" : "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        border: isActive
                          ? "1px solid rgba(45, 212, 191, 0.55)"
                          : "1px solid rgba(255, 255, 255, 0.12)",
                        background: isActive
                          ? "rgba(45, 212, 191, 0.16)"
                          : "rgba(255, 255, 255, 0.04)",
                        color: isActive ? "#2dd4bf" : "#cbd5e1",
                      }}
                    >
                      {isBusy ? (
                        <RefreshCw size={11} className="spin-icon" />
                      ) : isActive ? (
                        <Check size={11} />
                      ) : (
                        <Download size={11} />
                      )}
                      <span>v{ver}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Custom Any-Language Installer */}
      <div
        style={{
          marginTop: 12,
          paddingTop: 12,
          borderTop: "1px solid rgba(255, 255, 255, 0.07)",
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          alignItems: "center",
        }}
      >
        <Terminal size={14} color="#94a3b8" />
        <input
          type="text"
          className="setting-text-input"
          placeholder="Tool (e.g. rust, ruby, maven, node)"
          value={customTool}
          onChange={(e) => setCustomTool(e.target.value)}
          style={{ flex: "1 1 140px", minWidth: 120 }}
        />
        <input
          type="text"
          className="setting-text-input"
          placeholder="Version (e.g. 16.20, 8.0.432-tem, latest)"
          value={customVersion}
          onChange={(e) => setCustomVersion(e.target.value)}
          style={{ flex: "1 1 160px", minWidth: 140 }}
        />
        <button
          type="button"
          className="settings-reset-btn"
          disabled={!customTool.trim() || !customVersion.trim() || Boolean(installingKey)}
          onClick={() =>
            handleInstall(
              customTool.trim(),
              customVersion.trim(),
              customTool.trim().toLowerCase() === "java" ? "sdkman" : "mise"
            )
          }
          style={{
            background: "linear-gradient(135deg, #10b981, #0d9488)",
            color: "#fff",
            border: "none",
          }}
        >
          <Download size={13} />
          <span>Install Custom</span>
        </button>
      </div>

      {/* Dynamic Python Package Installer (pip3 + requirements.txt) */}
      <div
        style={{
          marginTop: 12,
          paddingTop: 12,
          borderTop: "1px solid rgba(255, 255, 255, 0.07)",
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            alignItems: "center",
          }}
        >
          <Terminal size={14} color="#2dd4bf" />
          <input
            type="text"
            className="setting-text-input"
            placeholder="Python packages (e.g. opencv-python-headless scikit-learn mahotas joblib)"
            value={pythonPkgInput}
            onChange={(e) => setPythonPkgInput(e.target.value)}
            style={{ flex: "1 1 240px", minWidth: 180 }}
          />
          <button
            type="button"
            className="settings-reset-btn"
            disabled={!pythonPkgInput.trim() || installingPip}
            onClick={async () => {
              const raw = pythonPkgInput.trim();
              if (!raw || installingPip) return;
              setInstallingPip(true);
              setStatusMsg({ type: "info", text: `Installing Python package(s): ${raw}...` });
              try {
                const res = await installWorkspacePythonPackages(workspaceId, {
                  packages: raw,
                  saveToRequirements: true,
                });
                setPythonPkgInput("");
                setStatusMsg({
                  type: "success",
                  text: `Installed ${(res.packages || []).join(", ")} and saved to requirements.txt.`,
                });
                loadRuntimes();
              } catch (err) {
                setStatusMsg({
                  type: "error",
                  text: err?.response?.data?.error || err?.response?.data?.output || "Failed to install Python packages.",
                });
              } finally {
                setInstallingPip(false);
              }
            }}
            style={{
              background: "linear-gradient(135deg, #2563eb, #0d9488)",
              color: "#fff",
              border: "none",
            }}
          >
            <Download size={13} />
            <span>{installingPip ? "Installing..." : "Install pip Package(s)"}</span>
          </button>
        </div>
        {pythonReqs.length > 0 && (
          <div style={{ marginTop: 8, fontSize: 11.5, color: "#94a3b8", display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
            <span>requirements.txt:</span>
            {pythonReqs.map((req) => (
              <span
                key={req}
                style={{
                  padding: "2px 8px",
                  borderRadius: 999,
                  background: "rgba(45, 212, 191, 0.12)",
                  border: "1px solid rgba(45, 212, 191, 0.25)",
                  color: "#5eead4",
                  fontFamily: "var(--ide-font-mono)",
                  fontSize: 11,
                }}
              >
                {req}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
