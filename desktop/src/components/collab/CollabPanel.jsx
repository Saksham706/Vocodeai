import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  Users,
  MessageSquare,
  Folder,
  Hash,
  Send,
  UserPlus,
  Link2,
  Check,
  RefreshCw,
  Trash2,
  FileCode2,
  X,
  Crosshair,
  ImagePlus,
  Paperclip,
  FolderUp,
  Download,
  FileText,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { isIgnoredArtifact } from "../../utils/buildTree";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import {
  getCollabMembers,
  inviteCollaborator,
  updateCollaboratorRole,
  removeCollaborator,
  generateInviteLink,
  joinWorkspaceByInvite,
  getFolderChannels,
  getFolderMessages,
  sendFolderMessage,
  acceptInvitation,
  declineInvitation,
} from "../../services/collabApi";
import "../../styles/collab.css";

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return String(name || "U").slice(0, 2).toUpperCase();
}

function formatTime(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export default function CollabPanel({ workspaceId, onClose, onUnreadChange }) {
  const navigate = useNavigate();
  const {
    activeFile,
    openFile,
    tree,
    selectedTarget,
    collabPresence,
    pendingInvitations,
    refreshInvitations,
    sendCollabWs,
    subscribeCollabEvents,
  } = useWorkspace();
  const { user } = useAuth();

  const [subTab, setSubTab] = useState("chat"); // "chat" | "team"
  const [members, setMembers] = useState([]);
  const [isOwner, setIsOwner] = useState(false);
  const [inviteCode, setInviteCode] = useState(null);
  const presenceUsers = collabPresence || [];

  // Folder Group Chat state
  const [channels, setChannels] = useState([{ folderPath: "", name: "general", messageCount: 0 }]);
  const [activeFolder, setActiveFolder] = useState("");
  const [messages, setMessages] = useState([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [draft, setDraft] = useState("");
  const [attachActiveFile, setAttachActiveFile] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [sending, setSending] = useState(false);
  const [typingUsers, setTypingUsers] = useState({});
  const imageInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);

  // Team / Invite state
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("editor");
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const activeFolderRef = useRef(activeFolder);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    activeFolderRef.current = activeFolder;
  }, [activeFolder]);

  // Extract folders from live workspace tree so new folders appear immediately
  const treeFolders = useMemo(() => {
    const set = new Set([""]);
    const walk = (nodes) => {
      const list = Array.isArray(nodes) ? nodes : nodes?.children || [];
      for (const n of list) {
        if (n.type === "folder" && n.path && !n.path.startsWith(".git")) {
          set.add(n.path.replace(/^[\\\/]+|[\\\/]+$/g, ""));
        }
        if (n.children) walk(n.children);
      }
    };
    if (tree) walk(tree);
    return Array.from(set);
  }, [tree]);

  const mergedChannels = useMemo(() => {
    const map = new Map();
    for (const ch of channels) {
      if (ch.folderPath && isIgnoredArtifact(ch.folderPath)) continue;
      map.set(ch.folderPath || "", ch);
    }
    for (const f of treeFolders) {
      if (!map.has(f)) {
        map.set(f, {
          folderPath: f,
          name: f === "" ? "general" : f.split("/").pop(),
          fullPath: f === "" ? "/ (workspace root)" : f,
          messageCount: 0,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.folderPath === "") return -1;
      if (b.folderPath === "") return 1;
      return a.folderPath.localeCompare(b.folderPath);
    });
  }, [channels, treeFolders]);

  const fetchMembers = useCallback(async () => {
    if (!workspaceId) return;
    try {
      const data = await getCollabMembers(workspaceId);
      setMembers(data.members || []);
      setIsOwner(Boolean(data.isOwner));
      setInviteCode(data.inviteCode || null);
    } catch (err) {
      console.warn("Failed to load collab members:", err.message);
    }
  }, [workspaceId]);

  const fetchChannels = useCallback(async () => {
    if (!workspaceId) return;
    try {
      const data = await getFolderChannels(workspaceId);
      if (data.channels) setChannels(data.channels);
    } catch (err) {
      console.warn("Failed to load folder channels:", err.message);
    }
  }, [workspaceId]);

  const fetchMessages = useCallback(
    async (folder) => {
      if (!workspaceId) return;
      setLoadingMsgs(true);
      try {
        const data = await getFolderMessages(workspaceId, folder);
        setMessages(data.messages || []);
      } catch (err) {
        console.warn("Failed to load folder messages:", err.message);
      } finally {
        setLoadingMsgs(false);
      }
    },
    [workspaceId]
  );

  useEffect(() => {
    fetchMembers();
    fetchChannels();
  }, [fetchMembers, fetchChannels]);

  useEffect(() => {
    fetchMessages(activeFolder);
  }, [activeFolder, fetchMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Subscribe to real-time collaboration events from WorkspaceContext
  useEffect(() => {
    if (!subscribeCollabEvents) return;
    return subscribeCollabEvents((payload) => {
      if (!payload) return;
      if (payload.type === "chat:message" && payload.message) {
        const incoming = payload.message;
        const msgFolder = incoming.folderPath || "";
        if (msgFolder === activeFolderRef.current) {
          setMessages((prev) => {
            if (prev.some((m) => m._id === incoming._id)) return prev;
            return [...prev, incoming];
          });
          onUnreadChange?.(0);
        }
        fetchChannels();
      } else if (payload.type === "chat:typing") {
        const folder = payload.folderPath || "";
        if (folder === activeFolderRef.current && payload.userId !== user?.id) {
          setTypingUsers((prev) => {
            const next = { ...prev };
            if (payload.isTyping) {
              next[payload.userId] = payload.name;
            } else {
              delete next[payload.userId];
            }
            return next;
          });
        }
      } else if (payload.type === "members:updated") {
        fetchMembers();
      } else if (payload.type === "file:tree-changed") {
        fetchChannels();
      }
    });
  }, [subscribeCollabEvents, user?.id, fetchMembers, fetchChannels, onUnreadChange]);

  useEffect(() => {
    sendCollabWs?.({
      type: "presence:update",
      activeFolder,
    });
  }, [activeFolder, sendCollabWs]);

  const handleSyncToCurrentFolder = () => {
    let targetFolder = "";
    if (selectedTarget?.type === "folder" && selectedTarget.path) {
      targetFolder = selectedTarget.path;
    } else if (activeFile && activeFile.includes("/")) {
      targetFolder = activeFile.split("/").slice(0, -1).join("/");
    }
    setActiveFolder(targetFolder.replace(/^[\\\/]+|[\\\/]+$/g, ""));
  };

  const emitTyping = (isTyping) => {
    sendCollabWs?.({
      type: "chat:typing",
      folderPath: activeFolder,
      isTyping,
    });
  };

  const handleDraftChange = (e) => {
    setDraft(e.target.value);
    emitTyping(true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => emitTyping(false), 1800);
  };

  const readFileAsDataUrl = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const formatBytes = (bytes = 0) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleImageFilesSelected = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;

    const added = [];
    for (const f of files.slice(0, 4)) {
      if (f.size > 4 * 1024 * 1024) {
        setFeedback({ type: "error", text: `${f.name} exceeds 4 MB limit.` });
        continue;
      }
      const dataUrl = await readFileAsDataUrl(f);
      added.push({
        kind: "image",
        name: f.name,
        mimeType: f.type || "image/png",
        size: f.size,
        dataUrl,
      });
    }
    if (added.length) setAttachments((prev) => [...prev, ...added].slice(0, 8));
  };

  const handleAnyFilesSelected = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;

    const added = [];
    for (const f of files.slice(0, 5)) {
      if (f.size > 4 * 1024 * 1024) {
        setFeedback({ type: "error", text: `${f.name} exceeds 4 MB limit.` });
        continue;
      }
      const dataUrl = await readFileAsDataUrl(f);
      added.push({
        kind: f.type?.startsWith("image/") ? "image" : "file",
        name: f.name,
        mimeType: f.type || "application/octet-stream",
        size: f.size,
        dataUrl,
      });
    }
    if (added.length) setAttachments((prev) => [...prev, ...added].slice(0, 8));
  };

  const handleFolderSelected = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;

    const rootName =
      (files[0].webkitRelativePath || "").split("/")[0] || "Shared Folder";
    const totalSize = files.reduce((acc, f) => acc + (f.size || 0), 0);
    const folderFiles = [];
    for (const f of files.slice(0, 25)) {
      let dataUrl = null;
      if (f.size <= 512 * 1024) {
        try {
          dataUrl = await readFileAsDataUrl(f);
        } catch {}
      }
      folderFiles.push({
        path: f.webkitRelativePath || f.name,
        size: f.size || 0,
        dataUrl,
      });
    }
    setAttachments((prev) =>
      [
        ...prev,
        {
          kind: "folder",
          name: rootName,
          mimeType: "inode/directory",
          size: totalSize,
          files: folderFiles,
        },
      ].slice(0, 8)
    );
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    const content = draft.trim();
    if ((!content && attachments.length === 0 && !attachActiveFile) || sending) return;

    setSending(true);
    emitTyping(false);
    try {
      const fileRef =
        attachActiveFile && activeFile ? { path: activeFile } : null;
      const data = await sendFolderMessage(workspaceId, {
        folderPath: activeFolder,
        content,
        type: "text",
        fileRef,
        attachments,
      });
      if (data.message) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === data.message._id)) return prev;
          return [...prev, data.message];
        });
      }
      setDraft("");
      setAttachActiveFile(false);
      setAttachments([]);
    } catch (err) {
      setFeedback({ type: "error", text: err.response?.data?.error || "Failed to send message" });
    } finally {
      setSending(false);
    }
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setFeedback(null);
    try {
      await inviteCollaborator(workspaceId, inviteEmail.trim(), inviteRole);
      setInviteEmail("");
      setFeedback({ type: "success", text: "Collaborator added to workspace." });
      fetchMembers();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err.response?.data?.error || "Could not invite user.",
      });
    }
  };

  const handleCopyInviteLink = async () => {
    try {
      let code = inviteCode;
      if (!code) {
        const res = await generateInviteLink(workspaceId, false);
        code = res.inviteCode;
        setInviteCode(code);
      }
      await navigator.clipboard.writeText(code);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch (err) {
      setFeedback({ type: "error", text: "Failed to copy invite code." });
    }
  };

  const handleRegenerateLink = async () => {
    try {
      const res = await generateInviteLink(workspaceId, true);
      setInviteCode(res.inviteCode);
      setFeedback({ type: "success", text: "Invite code regenerated." });
    } catch {
      setFeedback({ type: "error", text: "Failed to regenerate code." });
    }
  };

  const handleJoinByCode = async (e) => {
    e.preventDefault();
    const code = joinCodeInput.trim();
    if (!code) return;
    setFeedback(null);
    try {
      const res = await joinWorkspaceByInvite(code);
      setJoinCodeInput("");
      navigate(`/workspace/${res.workspaceId}`);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err.response?.data?.error || "Invalid invite code.",
      });
    }
  };

  const handleRoleChange = async (memberId, role) => {
    try {
      await updateCollaboratorRole(workspaceId, memberId, role);
      fetchMembers();
    } catch (err) {
      setFeedback({ type: "error", text: "Failed to update role." });
    }
  };

  const handleRemoveMember = async (memberId) => {
    try {
      await removeCollaborator(workspaceId, memberId);
      fetchMembers();
    } catch (err) {
      setFeedback({ type: "error", text: "Failed to remove member." });
    }
  };

  const handleAcceptInvite = async (targetWsId) => {
    try {
      await acceptInvitation(targetWsId);
      await refreshInvitations?.();
      navigate(`/workspace/${targetWsId}`);
    } catch {
      setFeedback({ type: "error", text: "Failed to accept invitation." });
    }
  };

  const handleDeclineInvite = async (targetWsId) => {
    try {
      await declineInvitation(targetWsId);
      await refreshInvitations?.();
    } catch {
      setFeedback({ type: "error", text: "Failed to decline invitation." });
    }
  };

  const onlineMap = useMemo(() => {
    const m = new Map();
    for (const u of presenceUsers) {
      m.set(u.userId, u);
    }
    return m;
  }, [presenceUsers]);

  const typingList = Object.values(typingUsers);

  return (
    <aside className="collab-panel">
      {/* Header */}
      <div className="collab-header">
        <div className="collab-header-left">
          <span className="collab-header-title">Collaborate</span>
          <span className="collab-online-pill" title="Online in this workspace">
            <span className="collab-online-dot" />
            {Math.max(presenceUsers.length, 1)} online
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button
            className="collab-icon-btn"
            onClick={() => setSubTab("team")}
            title="Invite Collaborators"
          >
            <UserPlus size={14} />
          </button>
          {onClose && (
            <button className="collab-icon-btn" onClick={onClose} title="Close Panel">
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="collab-tabs">
        <button
          className={`collab-tab-btn ${subTab === "chat" ? "active" : ""}`}
          onClick={() => {
            setSubTab("chat");
            onUnreadChange?.(0);
          }}
        >
          <MessageSquare size={13} />
          <span>Folder Chat</span>
          <span className="collab-tab-count">{mergedChannels.length}</span>
        </button>
        <button
          className={`collab-tab-btn ${subTab === "team" ? "active" : ""}`}
          onClick={() => setSubTab("team")}
        >
          <Users size={13} />
          <span>Team</span>
          <span className="collab-tab-count">{members.length}</span>
        </button>
      </div>

      {subTab === "chat" ? (
        <>
          {/* Folder-Based Group Channel Selector */}
          <div className="collab-channel-bar">
            <div className="collab-channel-label-row">
              <span>FOLDER GROUP CHANNELS</span>
              <button
                className="collab-sync-folder-btn"
                onClick={handleSyncToCurrentFolder}
                title="Switch to the folder of your currently open file"
              >
                <Crosshair size={11} />
                <span>Sync Active</span>
              </button>
            </div>
            <div className="collab-channel-chips">
              {mergedChannels.map((ch) => {
                const isActive = (ch.folderPath || "") === activeFolder;
                return (
                  <button
                    key={ch.folderPath || "__root__"}
                    className={`collab-channel-chip ${isActive ? "active" : ""}`}
                    onClick={() => setActiveFolder(ch.folderPath || "")}
                    title={ch.fullPath}
                  >
                    {ch.folderPath ? <Folder size={11} /> : <Hash size={11} />}
                    <span>{ch.folderPath || "general"}</span>
                    {ch.messageCount > 0 && (
                      <span className="collab-channel-badge">{ch.messageCount}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Message Feed */}
          <div className="collab-messages">
            {loadingMsgs ? (
              <div className="collab-empty-chat">Loading folder messages...</div>
            ) : messages.length === 0 ? (
              <div className="collab-empty-chat">
                No messages yet in{" "}
                <strong>#{activeFolder || "general"}</strong>.
                <br />
                Start a discussion with your workspace collaborators about this folder!
              </div>
            ) : (
              messages.map((msg) => {
                if (msg.type === "system") {
                  return (
                    <div key={msg._id} className="collab-system-msg">
                      {msg.content}
                    </div>
                  );
                }
                return (
                  <div key={msg._id} className="collab-msg-row">
                    <div className="collab-avatar">{getInitials(msg.senderName)}</div>
                    <div className="collab-msg-body">
                      <div className="collab-msg-meta">
                        <span className="collab-msg-sender">{msg.senderName}</span>
                        <span className="collab-msg-time">{formatTime(msg.createdAt)}</span>
                      </div>
                      {msg.content && <div className="collab-msg-text">{msg.content}</div>}
                      {msg.fileRef?.path && (
                        <button
                          type="button"
                          className="collab-file-chip"
                          onClick={() => openFile?.(msg.fileRef.path)}
                          title="Open file in editor"
                        >
                          <FileCode2 size={12} />
                          <span>{msg.fileRef.path}</span>
                        </button>
                      )}
                      {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                        <div className="collab-msg-attachments">
                          {msg.attachments.map((att, idx) => {
                            if (att.kind === "image" && att.dataUrl) {
                              return (
                                <div key={idx} className="collab-msg-image-wrap">
                                  <img
                                    src={att.dataUrl}
                                    alt={att.name}
                                    className="collab-msg-image"
                                    onClick={() => window.open(att.dataUrl, "_blank")}
                                    title="Click to view full image"
                                  />
                                </div>
                              );
                            }
                            if (att.kind === "folder") {
                              return (
                                <div key={idx} className="collab-msg-file-card">
                                  <div className="collab-msg-file-info">
                                    <Folder size={14} color="#f59e0b" />
                                    <span className="collab-msg-file-name">{att.name}</span>
                                    <span className="collab-msg-file-size">
                                      ({att.files?.length || 0} files · {formatBytes(att.size)})
                                    </span>
                                  </div>
                                </div>
                              );
                            }
                            return (
                              <div key={idx} className="collab-msg-file-card">
                                <div className="collab-msg-file-info">
                                  <FileText size={14} color="#38bdf8" />
                                  <span className="collab-msg-file-name">{att.name}</span>
                                  <span className="collab-msg-file-size">
                                    {formatBytes(att.size)}
                                  </span>
                                </div>
                                {att.dataUrl && (
                                  <a
                                    href={att.dataUrl}
                                    download={att.name}
                                    className="collab-icon-btn"
                                    title={`Download ${att.name}`}
                                  >
                                    <Download size={13} />
                                  </a>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {typingList.length > 0 && (
            <div className="collab-typing">
              {typingList.join(", ")} {typingList.length === 1 ? "is" : "are"} typing...
            </div>
          )}

          {/* Composer */}
          <form className="collab-composer" onSubmit={handleSend}>
            {/* Hidden Upload Inputs */}
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              multiple
              style={{ display: "none" }}
              onChange={handleImageFilesSelected}
            />
            <input
              ref={fileInputRef}
              type="file"
              multiple
              style={{ display: "none" }}
              onChange={handleAnyFilesSelected}
            />
            <input
              ref={folderInputRef}
              type="file"
              webkitdirectory="true"
              directory="true"
              multiple
              style={{ display: "none" }}
              onChange={handleFolderSelected}
            />

            {(attachActiveFile && activeFile) || attachments.length > 0 ? (
              <div className="collab-attach-preview">
                {attachActiveFile && activeFile && (
                  <span className="collab-attach-chip">
                    <FileCode2 size={12} />
                    <span>{activeFile}</span>
                    <button
                      type="button"
                      className="collab-icon-btn"
                      style={{ padding: 1 }}
                      onClick={() => setAttachActiveFile(false)}
                    >
                      <X size={11} />
                    </button>
                  </span>
                )}
                {attachments.map((att, idx) => (
                  <span key={idx} className="collab-attach-chip">
                    {att.kind === "image" && att.dataUrl ? (
                      <img src={att.dataUrl} alt={att.name} className="collab-attach-chip-img" />
                    ) : att.kind === "folder" ? (
                      <Folder size={12} />
                    ) : (
                      <FileText size={12} />
                    )}
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 130 }}>
                      {att.name}
                    </span>
                    <button
                      type="button"
                      className="collab-icon-btn"
                      style={{ padding: 1 }}
                      onClick={() =>
                        setAttachments((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            <div className="collab-composer-box">
              <textarea
                className="collab-textarea"
                rows={2}
                placeholder={`Message #${activeFolder || "general"}...`}
                value={draft}
                onChange={handleDraftChange}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
              />
              <div className="collab-composer-toolbar">
                <div className="collab-composer-tools">
                  <button
                    type="button"
                    className="collab-tool-btn"
                    onClick={() => imageInputRef.current?.click()}
                    title="Upload Image"
                  >
                    <ImagePlus size={15} />
                  </button>
                  <button
                    type="button"
                    className="collab-tool-btn"
                    onClick={() => fileInputRef.current?.click()}
                    title="Upload File"
                  >
                    <Paperclip size={15} />
                  </button>
                  <button
                    type="button"
                    className="collab-tool-btn"
                    onClick={() => folderInputRef.current?.click()}
                    title="Upload Folder"
                  >
                    <FolderUp size={15} />
                  </button>
                  {activeFile && (
                    <button
                      type="button"
                      className={`collab-tool-btn ${attachActiveFile ? "active" : ""}`}
                      onClick={() => setAttachActiveFile((v) => !v)}
                      title={`Reference active file: ${activeFile}`}
                    >
                      <FileCode2 size={15} />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className="collab-send-btn"
                  disabled={(!draft.trim() && attachments.length === 0 && !attachActiveFile) || sending}
                  title="Send Message"
                >
                  <Send size={13} />
                  <span>Send</span>
                </button>
              </div>
            </div>
          </form>
        </>
      ) : (
        /* Team & Invite Tab */
        <div className="collab-team-body">
          {feedback && (
            <div className={`collab-feedback ${feedback.type}`}>{feedback.text}</div>
          )}

          {pendingInvitations && pendingInvitations.length > 0 && (
            <div className="collab-section">
              <span className="collab-section-title" style={{ color: "#2dd4bf" }}>
                Your Invitations ({pendingInvitations.length})
              </span>
              {pendingInvitations.map((inv) => (
                <div
                  key={inv.workspaceId}
                  className="collab-member-card"
                  style={{
                    flexDirection: "column",
                    alignItems: "stretch",
                    gap: 8,
                    borderColor: "rgba(45, 212, 191, 0.35)",
                    background: "rgba(45, 212, 191, 0.06)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span className="collab-member-name">{inv.workspaceName}</span>
                    <span className="collab-role-badge">{inv.role}</span>
                  </div>
                  <span className="collab-member-sub">
                    Invited by {inv.invitedByName || inv.invitedByEmail}
                  </span>
                  <div className="collab-invite-row">
                    <button
                      type="button"
                      className="collab-primary-btn"
                      onClick={() => handleAcceptInvite(inv.workspaceId)}
                    >
                      <Check size={12} />
                      <span>Accept & Open</span>
                    </button>
                    <button
                      type="button"
                      className="collab-secondary-btn"
                      onClick={() => handleDeclineInvite(inv.workspaceId)}
                    >
                      <span>Decline</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {isOwner && (
            <>
              <div className="collab-section">
                <span className="collab-section-title">Invite by Email</span>
                <form className="collab-invite-form" onSubmit={handleInvite}>
                  <input
                    type="email"
                    className="collab-input"
                    placeholder="teammate@example.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    required
                  />
                  <div className="collab-invite-row">
                    <select
                      className="collab-select"
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value)}
                    >
                      <option value="editor">Editor</option>
                      <option value="viewer">Viewer</option>
                    </select>
                    <button type="submit" className="collab-primary-btn">
                      <UserPlus size={13} />
                      <span>Invite</span>
                    </button>
                  </div>
                </form>
              </div>

              <div className="collab-section">
                <span className="collab-section-title">Workspace Invite Code</span>
                {inviteCode && (
                  <div
                    style={{
                      padding: "6px 10px",
                      borderRadius: 6,
                      background: "rgba(45, 212, 191, 0.08)",
                      border: "1px dashed rgba(45, 212, 191, 0.35)",
                      color: "#2dd4bf",
                      fontFamily: "monospace",
                      fontSize: 13,
                      fontWeight: 700,
                      letterSpacing: "0.14em",
                      textAlign: "center",
                    }}
                  >
                    {inviteCode}
                  </div>
                )}
                <div className="collab-invite-row">
                  <button
                    type="button"
                    className="collab-secondary-btn"
                    style={{ flex: 1 }}
                    onClick={handleCopyInviteLink}
                  >
                    {copiedLink ? <Check size={13} color="#34d399" /> : <Link2 size={13} />}
                    <span>{copiedLink ? "Code Copied!" : "Copy Invite Code"}</span>
                  </button>
                  <button
                    type="button"
                    className="collab-secondary-btn"
                    onClick={handleRegenerateLink}
                    title="Regenerate invite code"
                  >
                    <RefreshCw size={13} />
                  </button>
                </div>
              </div>
            </>
          )}

          <div className="collab-section">
            <span className="collab-section-title">Join Workspace by Code</span>
            <form className="collab-invite-row" onSubmit={handleJoinByCode}>
              <input
                type="text"
                className="collab-input"
                placeholder="Enter invite code (e.g. A8F2K9B4)"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value)}
                style={{ fontFamily: "monospace", textTransform: "uppercase" }}
              />
              <button type="submit" className="collab-secondary-btn">
                Join
              </button>
            </form>
          </div>

          <div className="collab-section">
            <span className="collab-section-title">
              Workspace Members ({members.length})
            </span>
            {members.map((m) => {
              const live = onlineMap.get(m.userId);
              const isOnline = Boolean(live || m.online);
              const isSelf = String(m.userId) === String(user?.id);
              return (
                <div key={m.userId} className="collab-member-card">
                  <div className="collab-member-info">
                    <div className="collab-avatar" style={{ position: "relative" }}>
                      {getInitials(m.name)}
                      {isOnline && (
                        <span
                          style={{
                            position: "absolute",
                            bottom: -2,
                            right: -2,
                            width: 8,
                            height: 8,
                            borderRadius: "50%",
                            background: "#10b981",
                            border: "1.5px solid #020708",
                          }}
                        />
                      )}
                    </div>
                    <div className="collab-member-text">
                      <span className="collab-member-name">
                        {m.name} {isSelf ? "(You)" : ""}
                      </span>
                      {live?.activeFile ? (
                        <button
                          type="button"
                          onClick={() => openFile?.(live.activeFile)}
                          title={`Open ${live.activeFile}`}
                          style={{
                            background: "transparent",
                            border: "none",
                            padding: 0,
                            textAlign: "left",
                            cursor: "pointer",
                            fontSize: 10.5,
                            color: "#2dd4bf",
                            fontWeight: 500,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          Editing {live.activeFile.split("/").pop()}
                        </button>
                      ) : (
                        <span className="collab-member-sub">
                          {m.status === "pending" ? "Pending invite · " : ""}
                          {m.email}
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    {m.status === "pending" && (
                      <span
                        className="collab-role-badge"
                        style={{
                          background: "rgba(234, 179, 8, 0.14)",
                          color: "#facc15",
                          borderColor: "rgba(234, 179, 8, 0.35)",
                        }}
                      >
                        Pending
                      </span>
                    )}
                    {isOwner && m.role !== "owner" ? (
                      <>
                        <select
                          className="collab-select"
                          style={{ padding: "3px 5px", fontSize: 10.5 }}
                          value={m.role}
                          onChange={(e) => handleRoleChange(m.userId, e.target.value)}
                        >
                          <option value="editor">Editor</option>
                          <option value="viewer">Viewer</option>
                        </select>
                        <button
                          type="button"
                          className="collab-icon-btn"
                          onClick={() => handleRemoveMember(m.userId)}
                          title="Remove member"
                        >
                          <Trash2 size={13} />
                        </button>
                      </>
                    ) : (
                      <span className="collab-role-badge">{m.role}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
}
