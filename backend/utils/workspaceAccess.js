import mongoose from "mongoose";
import Workspace from "../models/Workspace.js";

/**
 * Resolves a workspace and verifies whether userId is the owner or an authorized collaborator.
 * Returns { workspace, isOwner, role, ownerId } or null if not found / unauthorized.
 */
export async function getAuthorizedWorkspace(
  workspaceId,
  userId,
  { requireWrite = false, requireOwner = false } = {}
) {
  if (!workspaceId || !userId || !mongoose.Types.ObjectId.isValid(String(workspaceId))) {
    return null;
  }

  const workspace = await Workspace.findById(workspaceId);
  if (!workspace) return null;

  const uid = String(userId);
  const ownerId = String(workspace.userId);

  if (ownerId === uid) {
    return { workspace, isOwner: true, role: "owner", ownerId };
  }

  if (requireOwner) {
    return null;
  }

  const collab = (workspace.collaborators || []).find(
    (c) => String(c.userId) === uid && c.status !== "pending"
  );

  if (!collab) {
    return null;
  }

  if (requireWrite && collab.role !== "editor") {
    return null;
  }

  return {
    workspace,
    isOwner: false,
    role: collab.role || "editor",
    ownerId,
  };
}
