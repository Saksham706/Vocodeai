import api from "../utils/api";

export async function getCollabMembers(workspaceId) {
  const res = await api.get(`/collab/${workspaceId}/members`);
  return res.data;
}

export async function inviteCollaborator(workspaceId, email, role = "editor") {
  const res = await api.post(`/collab/${workspaceId}/invite`, { email, role });
  return res.data;
}

export async function updateCollaboratorRole(workspaceId, memberId, role) {
  const res = await api.patch(`/collab/${workspaceId}/members/${memberId}`, { role });
  return res.data;
}

export async function removeCollaborator(workspaceId, memberId) {
  const res = await api.delete(`/collab/${workspaceId}/members/${memberId}`);
  return res.data;
}

export async function generateInviteLink(workspaceId, regenerate = false) {
  const res = await api.post(`/collab/${workspaceId}/invite-link`, { regenerate });
  return res.data;
}

export async function joinWorkspaceByInvite(inviteCode) {
  const res = await api.post(`/collab/join/${encodeURIComponent(inviteCode)}`);
  return res.data;
}

export async function getFolderChannels(workspaceId) {
  const res = await api.get(`/collab/${workspaceId}/channels`);
  return res.data;
}

export async function getFolderMessages(workspaceId, folderPath = "", limit = 60) {
  const res = await api.get(`/collab/${workspaceId}/messages`, {
    params: { folderPath, limit },
  });
  return res.data;
}

export async function sendFolderMessage(workspaceId, payload) {
  const res = await api.post(`/collab/${workspaceId}/messages`, payload);
  return res.data;
}

export async function getMyInvitations() {
  const res = await api.get("/collab/invitations");
  return res.data;
}

export async function acceptInvitation(workspaceId) {
  const res = await api.post(`/collab/invitations/${workspaceId}/accept`);
  return res.data;
}

export async function declineInvitation(workspaceId) {
  const res = await api.post(`/collab/invitations/${workspaceId}/decline`);
  return res.data;
}
