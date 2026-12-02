import api from "../utils/api";

export async function getWorkspaceRuntimes(workspaceId) {
  const res = await api.get(`/runtimes/${workspaceId}`);
  return res.data;
}

export async function installWorkspaceRuntime(workspaceId, { tool, version, manager }) {
  const res = await api.post(`/runtimes/${workspaceId}/install`, {
    tool,
    version,
    manager,
  });
  return res.data;
}
