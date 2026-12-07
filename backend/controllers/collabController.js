import crypto from "crypto";
import mongoose from "mongoose";
import Workspace from "../models/Workspace.js";
import User from "../models/User.js";
import FileNode from "../models/FileNode.js";
import WorkspaceMessage from "../models/WorkspaceMessage.js";
import { getAuthorizedWorkspace } from "../utils/workspaceAccess.js";
import {
  broadcastToWorkspace,
  broadcastToUser,
  getOnlineUserIds,
} from "../services/collabSocket.js";

function formatUserName(user) {
  if (!user) return "Developer";
  const full = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  return full || user.email?.split("@")[0] || "Developer";
}

function normalizeFolder(folderPath) {
  return String(folderPath || "")
    .replace(/^[\\\/]+|[\\\/]+$/g, "")
    .replace(/\\/g, "/");
}

/* ========== GET MEMBERS & PRESENCE ========== */
export async function getMembers(req, res) {
  try {
    const { workspaceId } = req.params;
    const access = await getAuthorizedWorkspace(workspaceId, req.user.id);
    if (!access) {
      return res.status(403).json({ error: "Access denied to workspace" });
    }

    const ws = access.workspace;
    const ownerUser = await User.findById(ws.userId)
      .select("firstName lastName email avatar")
      .lean();

    const collabIds = (ws.collaborators || []).map((c) => c.userId);
    const collabUsers = await User.find({ _id: { $in: collabIds } })
      .select("firstName lastName email avatar")
      .lean();
    const userMap = new Map(collabUsers.map((u) => [String(u._id), u]));

    const onlineSet = new Set(getOnlineUserIds(workspaceId));

    const members = [
      {
        userId: String(ws.userId),
        name: formatUserName(ownerUser),
        email: ownerUser?.email || "",
        avatar: ownerUser?.avatar || "default",
        role: "owner",
        online: onlineSet.has(String(ws.userId)),
      },
      ...(ws.collaborators || []).map((c) => {
        const u = userMap.get(String(c.userId));
        return {
          userId: String(c.userId),
          name: formatUserName(u) || c.email.split("@")[0],
          email: u?.email || c.email,
          avatar: u?.avatar || "default",
          role: c.role || "editor",
          status: c.status || "accepted",
          addedAt: c.addedAt,
          online: onlineSet.has(String(c.userId)),
        };
      }),
    ];

    res.json({
      workspaceId: String(ws._id),
      workspaceName: ws.name,
      isOwner: access.isOwner,
      myRole: access.role,
      inviteCode: access.isOwner ? ws.inviteCode : null,
      members,
    });
  } catch (err) {
    console.error("GET COLLAB MEMBERS ERROR:", err);
    res.status(500).json({ error: "Failed to load members" });
  }
}

/* ========== INVITE BY EMAIL ========== */
export async function inviteMember(req, res) {
  try {
    const { workspaceId } = req.params;
    const { email, role = "editor" } = req.body;

    const access = await getAuthorizedWorkspace(workspaceId, req.user.id, {
      requireOwner: true,
    });
    if (!access) {
      return res.status(403).json({ error: "Only the workspace owner can invite members" });
    }

    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail) {
      return res.status(400).json({ error: "Email is required" });
    }

    const validRole = role === "viewer" ? "viewer" : "editor";
    const targetUser = await User.findOne({ email: cleanEmail })
      .select("firstName lastName email avatar")
      .lean();

    if (!targetUser) {
      return res.status(404).json({
        error: "No Vocodeai account found with that email. Share an invite link instead.",
      });
    }

    if (String(targetUser._id) === String(access.ownerId)) {
      return res.status(400).json({ error: "You are already the workspace owner" });
    }

    const ws = access.workspace;
    const inviter = await User.findById(req.user.id)
      .select("firstName lastName email")
      .lean();
    const inviterName = formatUserName(inviter);

    const existing = (ws.collaborators || []).find(
      (c) => String(c.userId) === String(targetUser._id)
    );

    if (existing) {
      existing.role = validRole;
      existing.invitedByName = inviterName;
    } else {
      ws.collaborators.push({
        userId: targetUser._id,
        email: targetUser.email,
        role: validRole,
        status: "pending",
        invitedByName: inviterName,
      });
    }

    await ws.save();

    broadcastToWorkspace(workspaceId, { type: "members:updated" });
    broadcastToUser(String(targetUser._id), {
      type: "invitations:updated",
      workspaceId: String(ws._id),
      workspaceName: ws.name,
      invitedByName: inviterName,
    });

    res.json({
      success: true,
      member: {
        userId: String(targetUser._id),
        name: formatUserName(targetUser),
        email: targetUser.email,
        avatar: targetUser.avatar || "default",
        role: validRole,
        status: existing ? existing.status || "accepted" : "pending",
      },
    });
  } catch (err) {
    console.error("INVITE MEMBER ERROR:", err);
    res.status(500).json({ error: "Failed to invite collaborator" });
  }
}

/* ========== UPDATE MEMBER ROLE ========== */
export async function updateMemberRole(req, res) {
  try {
    const { workspaceId, memberId } = req.params;
    const { role } = req.body;

    const access = await getAuthorizedWorkspace(workspaceId, req.user.id, {
      requireOwner: true,
    });
    if (!access) {
      return res.status(403).json({ error: "Only the workspace owner can update roles" });
    }

    const validRole = role === "viewer" ? "viewer" : "editor";
    const ws = access.workspace;
    const target = (ws.collaborators || []).find(
      (c) => String(c.userId) === String(memberId)
    );

    if (!target) {
      return res.status(404).json({ error: "Collaborator not found" });
    }

    target.role = validRole;
    await ws.save();

    broadcastToWorkspace(workspaceId, { type: "members:updated" });
    res.json({ success: true, role: validRole });
  } catch (err) {
    console.error("UPDATE ROLE ERROR:", err);
    res.status(500).json({ error: "Failed to update role" });
  }
}

/* ========== REMOVE MEMBER / LEAVE WORKSPACE ========== */
export async function removeMember(req, res) {
  try {
    const { workspaceId, memberId } = req.params;
    const access = await getAuthorizedWorkspace(workspaceId, req.user.id);
    if (!access) {
      return res.status(403).json({ error: "Access denied" });
    }

    const isSelfLeave = String(req.user.id) === String(memberId);
    if (!access.isOwner && !isSelfLeave) {
      return res.status(403).json({ error: "Only the owner can remove other collaborators" });
    }

    if (String(memberId) === String(access.ownerId)) {
      return res.status(400).json({ error: "Workspace owner cannot be removed" });
    }

    const ws = access.workspace;
    ws.collaborators = (ws.collaborators || []).filter(
      (c) => String(c.userId) !== String(memberId)
    );
    await ws.save();

    broadcastToWorkspace(workspaceId, { type: "members:updated" });
    res.json({ success: true });
  } catch (err) {
    console.error("REMOVE MEMBER ERROR:", err);
    res.status(500).json({ error: "Failed to remove member" });
  }
}

/* ========== GENERATE / REGENERATE INVITE LINK ========== */
export async function generateInviteLink(req, res) {
  try {
    const { workspaceId } = req.params;
    const { regenerate = false } = req.body || {};

    const access = await getAuthorizedWorkspace(workspaceId, req.user.id, {
      requireOwner: true,
    });
    if (!access) {
      return res.status(403).json({ error: "Only the workspace owner can manage invite links" });
    }

    const ws = access.workspace;
    if (!ws.inviteCode || regenerate) {
      ws.inviteCode = crypto.randomBytes(4).toString("hex").toUpperCase();
      await ws.save();
    }

    res.json({ inviteCode: ws.inviteCode });
  } catch (err) {
    console.error("GENERATE INVITE LINK ERROR:", err);
    res.status(500).json({ error: "Failed to generate invite code" });
  }
}

/* ========== JOIN WORKSPACE VIA INVITE CODE ========== */
export async function joinByInviteCode(req, res) {
  try {
    const cleanCode = String(req.params.inviteCode || "").trim();
    if (!cleanCode) {
      return res.status(400).json({ error: "Invite code is required" });
    }

    const ws = await Workspace.findOne({
      inviteCode: { $in: [cleanCode, cleanCode.toUpperCase()] },
    });
    if (!ws) {
      return res.status(404).json({ error: "Invalid or expired invite code" });
    }

    const uid = String(req.user.id);
    if (String(ws.userId) === uid) {
      return res.json({ workspaceId: String(ws._id), role: "owner", alreadyMember: true });
    }

    const existing = (ws.collaborators || []).find((c) => String(c.userId) === uid);
    if (existing) {
      return res.json({
        workspaceId: String(ws._id),
        role: existing.role,
        alreadyMember: true,
      });
    }

    const user = await User.findById(uid).select("firstName lastName email").lean();
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    ws.collaborators.push({
      userId: user._id,
      email: user.email,
      role: "editor",
    });
    await ws.save();

    const sysMsg = await WorkspaceMessage.create({
      workspaceId: ws._id,
      folderPath: "",
      senderId: user._id,
      senderName: formatUserName(user),
      senderEmail: user.email,
      content: `${formatUserName(user)} joined via invite link.`,
      type: "system",
    });

    broadcastToWorkspace(String(ws._id), { type: "members:updated" });
    broadcastToWorkspace(String(ws._id), { type: "chat:message", message: sysMsg });

    res.json({
      workspaceId: String(ws._id),
      role: "editor",
      alreadyMember: false,
    });
  } catch (err) {
    console.error("JOIN BY INVITE ERROR:", err);
    res.status(500).json({ error: "Failed to join workspace" });
  }
}

/* ========== LIST FOLDER GROUP CHAT CHANNELS ========== */
export async function getFolderChannels(req, res) {
  try {
    const { workspaceId } = req.params;
    const access = await getAuthorizedWorkspace(workspaceId, req.user.id);
    if (!access) {
      return res.status(403).json({ error: "Access denied" });
    }

    const wsStr = String(workspaceId);
    const wsQuery = mongoose.Types.ObjectId.isValid(wsStr)
      ? { $or: [{ workspaceId: wsStr }, { workspaceId: new mongoose.Types.ObjectId(wsStr) }] }
      : { workspaceId: wsStr };

    // Get all folders from FileNode
    const nodes = await FileNode.find({ ...wsQuery, type: "folder" })
      .select("path")
      .lean();

    // Also derive parent folders from file paths in case intermediate folders weren't explicitly saved
    const fileNodes = await FileNode.find({ ...wsQuery, type: "file" })
      .select("path")
      .lean();

    const folderSet = new Set([""]); // "" = # general (workspace root)
    for (const n of nodes) {
      const clean = normalizeFolder(n.path);
      if (clean && !clean.startsWith(".git")) {
        folderSet.add(clean);
      }
    }
    for (const f of fileNodes) {
      const clean = normalizeFolder(f.path);
      const parts = clean.split("/");
      if (parts.length > 1) {
        let acc = "";
        for (let i = 0; i < parts.length - 1; i++) {
          acc = acc ? `${acc}/${parts[i]}` : parts[i];
          if (!acc.startsWith(".git")) {
            folderSet.add(acc);
          }
        }
      }
    }

    // Aggregate message counts & last message per folderPath
    const stats = await WorkspaceMessage.aggregate([
      { $match: { workspaceId: new mongoose.Types.ObjectId(wsStr) } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: "$folderPath",
          count: { $sum: 1 },
          lastMessage: { $first: "$content" },
          lastSender: { $first: "$senderName" },
          lastAt: { $first: "$createdAt" },
        },
      },
    ]);

    const statMap = new Map(stats.map((s) => [s._id || "", s]));
    for (const s of stats) {
      if (s._id) folderSet.add(s._id);
    }

    const channels = Array.from(folderSet)
      .sort((a, b) => {
        if (a === "") return -1;
        if (b === "") return 1;
        return a.localeCompare(b);
      })
      .map((folderPath) => {
        const st = statMap.get(folderPath);
        return {
          folderPath,
          name: folderPath === "" ? "general" : folderPath.split("/").pop(),
          fullPath: folderPath === "" ? "/ (workspace root)" : folderPath,
          messageCount: st?.count || 0,
          lastMessage: st?.lastMessage || null,
          lastSender: st?.lastSender || null,
          lastAt: st?.lastAt || null,
        };
      });

    res.json({ channels });
  } catch (err) {
    console.error("GET FOLDER CHANNELS ERROR:", err);
    res.status(500).json({ error: "Failed to load folder channels" });
  }
}

/* ========== GET MESSAGES FOR A FOLDER CHANNEL ========== */
export async function getMessages(req, res) {
  try {
    const { workspaceId } = req.params;
    const folderPath = normalizeFolder(req.query.folderPath);
    const limit = Math.min(parseInt(req.query.limit, 10) || 60, 150);

    const access = await getAuthorizedWorkspace(workspaceId, req.user.id);
    if (!access) {
      return res.status(403).json({ error: "Access denied" });
    }

    const messages = await WorkspaceMessage.find({
      workspaceId,
      folderPath,
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    res.json({
      folderPath,
      messages: messages.reverse(),
    });
  } catch (err) {
    console.error("GET MESSAGES ERROR:", err);
    res.status(500).json({ error: "Failed to load chat messages" });
  }
}

/* ========== POST MESSAGE TO A FOLDER CHANNEL ========== */
export async function postMessage(req, res) {
  try {
    const { workspaceId } = req.params;
    const {
      folderPath = "",
      content = "",
      type = "text",
      fileRef = null,
      attachments = [],
    } = req.body;

    const access = await getAuthorizedWorkspace(workspaceId, req.user.id);
    if (!access) {
      return res.status(403).json({ error: "Access denied" });
    }

    const trimmed = String(content || "").trim();
    const safeAttachments = Array.isArray(attachments) ? attachments.slice(0, 8) : [];

    if (!trimmed && safeAttachments.length === 0 && !fileRef?.path) {
      return res.status(400).json({ error: "Message content or attachment is required" });
    }

    const user = await User.findById(req.user.id)
      .select("firstName lastName email avatar")
      .lean();

    const cleanFolder = normalizeFolder(folderPath);
    const msg = await WorkspaceMessage.create({
      workspaceId,
      folderPath: cleanFolder,
      senderId: req.user.id,
      senderName: formatUserName(user),
      senderEmail: user?.email || "",
      senderAvatar: user?.avatar || "default",
      content: trimmed,
      type: type === "code" ? "code" : "text",
      fileRef: fileRef && fileRef.path ? fileRef : undefined,
      attachments: safeAttachments,
    });

    broadcastToWorkspace(workspaceId, {
      type: "chat:message",
      message: msg,
    });

    res.status(201).json({ message: msg });
  } catch (err) {
    console.error("POST MESSAGE ERROR:", err);
    res.status(500).json({ error: "Failed to send message" });
  }
}

/* ========== GET PENDING INVITATIONS FOR CURRENT USER ========== */
export async function getMyInvitations(req, res) {
  try {
    const uid = req.user.id;
    const workspaces = await Workspace.find({
      collaborators: {
        $elemMatch: { userId: uid, status: "pending" },
      },
    })
      .select("name userId collaborators createdAt")
      .lean();

    const ownerIds = workspaces.map((w) => w.userId);
    const owners = await User.find({ _id: { $in: ownerIds } })
      .select("firstName lastName email")
      .lean();
    const ownerMap = new Map(owners.map((o) => [String(o._id), o]));

    const invitations = workspaces.map((ws) => {
      const entry = (ws.collaborators || []).find(
        (c) => String(c.userId) === String(uid) && c.status === "pending"
      );
      const owner = ownerMap.get(String(ws.userId));
      return {
        workspaceId: String(ws._id),
        workspaceName: ws.name,
        role: entry?.role || "editor",
        invitedByName: entry?.invitedByName || formatUserName(owner),
        invitedByEmail: owner?.email || "",
        addedAt: entry?.addedAt || ws.createdAt,
      };
    });

    res.json({ invitations });
  } catch (err) {
    console.error("GET INVITATIONS ERROR:", err);
    res.status(500).json({ error: "Failed to load invitations" });
  }
}

/* ========== ACCEPT WORKSPACE INVITATION ========== */
export async function acceptInvitation(req, res) {
  try {
    const { workspaceId } = req.params;
    const uid = String(req.user.id);

    const ws = await Workspace.findById(workspaceId);
    if (!ws) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    const entry = (ws.collaborators || []).find(
      (c) => String(c.userId) === uid
    );
    if (!entry) {
      return res.status(404).json({ error: "Invitation not found" });
    }

    entry.status = "accepted";
    await ws.save();

    const user = await User.findById(uid).select("firstName lastName email").lean();
    const sysMsg = await WorkspaceMessage.create({
      workspaceId: ws._id,
      folderPath: "",
      senderId: uid,
      senderName: formatUserName(user),
      senderEmail: user?.email || "",
      content: `${formatUserName(user)} accepted the invitation and joined as ${entry.role}.`,
      type: "system",
    });

    broadcastToWorkspace(String(ws._id), { type: "members:updated" });
    broadcastToWorkspace(String(ws._id), { type: "chat:message", message: sysMsg });

    res.json({ success: true, workspaceId: String(ws._id) });
  } catch (err) {
    console.error("ACCEPT INVITATION ERROR:", err);
    res.status(500).json({ error: "Failed to accept invitation" });
  }
}

/* ========== DECLINE WORKSPACE INVITATION ========== */
export async function declineInvitation(req, res) {
  try {
    const { workspaceId } = req.params;
    const uid = String(req.user.id);

    const ws = await Workspace.findById(workspaceId);
    if (!ws) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    ws.collaborators = (ws.collaborators || []).filter(
      (c) => String(c.userId) !== uid
    );
    await ws.save();

    broadcastToWorkspace(String(ws._id), { type: "members:updated" });
    res.json({ success: true });
  } catch (err) {
    console.error("DECLINE INVITATION ERROR:", err);
    res.status(500).json({ error: "Failed to decline invitation" });
  }
}
