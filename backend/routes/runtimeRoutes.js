import express from "express";
import { auth } from "../middleware/auth.js";
import {
  getWorkspaceRuntimes,
  installWorkspaceRuntime,
} from "../controllers/runtimeController.js";

const router = express.Router();

router.get("/:workspaceId", auth, getWorkspaceRuntimes);
router.post("/:workspaceId/install", auth, installWorkspaceRuntime);

export default router;
