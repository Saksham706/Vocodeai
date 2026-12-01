import express from "express";
import { auth } from "../middleware/auth.js";
import {
  getMembers,
  inviteMember,
  updateMemberRole,
  removeMember,
  generateInviteLink,
  joinByInviteCode,
  getFolderChannels,
  getMessages,
  postMessage,
  getMyInvitations,
  acceptInvitation,
  declineInvitation,
} from "../controllers/collabController.js";

const router = express.Router();

router.get("/invitations", auth, getMyInvitations);
router.post("/invitations/:workspaceId/accept", auth, acceptInvitation);
router.post("/invitations/:workspaceId/decline", auth, declineInvitation);
router.post("/join/:inviteCode", auth, joinByInviteCode);
router.get("/:workspaceId/members", auth, getMembers);
router.post("/:workspaceId/invite", auth, inviteMember);
router.patch("/:workspaceId/members/:memberId", auth, updateMemberRole);
router.delete("/:workspaceId/members/:memberId", auth, removeMember);
router.post("/:workspaceId/invite-link", auth, generateInviteLink);
router.get("/:workspaceId/channels", auth, getFolderChannels);
router.get("/:workspaceId/messages", auth, getMessages);
router.post("/:workspaceId/messages", auth, postMessage);

export default router;
