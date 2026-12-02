import express from "express";
import { auth } from "../middleware/auth.js";
import {
  getWorkspaceRuntimes,
  installWorkspaceRuntime,
  getWorkspacePythonPackages,
  installWorkspacePythonPackages,
} from "../controllers/runtimeController.js";

const router = express.Router();

router.get("/:workspaceId", auth, getWorkspaceRuntimes);
router.post("/:workspaceId/install", auth, installWorkspaceRuntime);
router.get("/:workspaceId/python/packages", auth, getWorkspacePythonPackages);
router.post("/:workspaceId/python/install", auth, installWorkspacePythonPackages);

export default router;
