import express from "express";
import { auth } from "../middleware/auth.js";
import Workspace from "../models/Workspace.js";
import { getAuthorizedWorkspace } from "../utils/workspaceAccess.js";
import {
  createWorkspace,
  listWorkspaces,
  deleteWorkspace,
  renameWorkspace,
  duplicateWorkspace,
  togglePin,
  importWorkspace,
  exportWorkspaces,
  scanLocalFolder,
  getCommonFolders,
  getTemplates,
} from "../controllers/workspaceController.js";
import { hydrateWorkspace } from "../services/hydrateWorkspace.js";

const router = express.Router();

router.get("/templates", getTemplates);
router.get("/", auth, listWorkspaces);
router.post("/", auth, createWorkspace);
router.post("/import", auth, importWorkspace);
router.post("/export", auth, exportWorkspaces);
router.post("/scan-local-folder", auth, scanLocalFolder);
router.get("/common-folders", auth, getCommonFolders);
router.delete("/:id", auth, deleteWorkspace);
router.patch("/:id/rename", auth, renameWorkspace);
router.post("/:id/duplicate", auth, duplicateWorkspace);
router.patch("/:id/pin", auth, togglePin);

/* GET SINGLE WORKSPACE (FOR EDITOR PAGE) */
router.get("/:id", auth, async (req, res) => {
  const access = await getAuthorizedWorkspace(req.params.id, req.user.id);

  if (!access) {
    return res.status(404).json({ error: "Workspace not found" });
  }

  const wsObj = access.workspace.toObject ? access.workspace.toObject() : access.workspace;
  res.json({
    ...wsObj,
    isShared: !access.isOwner,
    myRole: access.role,
  });
});

router.post("/:id/hydrate", auth, async (req, res) => {
  try {
    const access = await getAuthorizedWorkspace(req.params.id, req.user.id);
    if (!access) {
      return res.status(404).json({ error: "Workspace not found" });
    }

    await hydrateWorkspace(access.ownerId, req.params.id);

    res.json({
      success: true,
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      error: "Hydrate failed",
    });
  }
});

export default router;
