import { WebSocketServer, WebSocket } from "ws";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { getAuthorizedWorkspace } from "../utils/workspaceAccess.js";

export const collabWss = new WebSocketServer({ noServer: true });

// Map<workspaceId, Set<WebSocket>>
const rooms = new Map();
// Map<userId, Set<WebSocket>>
const userSockets = new Map();

function getPresenceList(workspaceId) {
  const room = rooms.get(String(workspaceId));
  if (!room) return [];

  const byUser = new Map();
  for (const client of room) {
    if (client.readyState === WebSocket.OPEN && client.collabUser) {
      byUser.set(String(client.collabUser.userId), {
        userId: String(client.collabUser.userId),
        name: client.collabUser.name,
        email: client.collabUser.email,
        avatar: client.collabUser.avatar,
        role: client.collabUser.role,
        activeFile: client.collabUser.activeFile || null,
        activeFolder: client.collabUser.activeFolder ?? "",
      });
    }
  }
  return Array.from(byUser.values());
}

export function broadcastToWorkspace(workspaceId, payload, excludeWs = null) {
  const room = rooms.get(String(workspaceId));
  if (!room) return;

  const serialized = JSON.stringify(payload);
  for (const client of room) {
    if (client !== excludeWs && client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  }
}

export function broadcastToUser(userId, payload) {
  const sockets = userSockets.get(String(userId));
  if (!sockets) return;
  const serialized = JSON.stringify(payload);
  for (const client of sockets) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  }
}

export function getOnlineUserIds(workspaceId) {
  return getPresenceList(workspaceId).map((u) => u.userId);
}

export async function handleCollabUpgrade(req, socket, head) {
  try {
    const url = new URL(req.url || "", "http://localhost");
    const token = url.searchParams.get("token");
    const workspaceId = url.searchParams.get("workspaceId");

    if (!token) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      socket.destroy();
      return;
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    let role = "user";

    if (workspaceId) {
      const access = await getAuthorizedWorkspace(workspaceId, decoded.id);
      if (!access) {
        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        socket.destroy();
        return;
      }
      role = access.role;
    }

    const user = await User.findById(decoded.id)
      .select("firstName lastName email avatar")
      .lean();

    const fullName =
      [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() ||
      user?.email?.split("@")[0] ||
      "Developer";

    collabWss.handleUpgrade(req, socket, head, (ws) => {
      ws.collabWorkspaceId = workspaceId ? String(workspaceId) : null;
      ws.collabUser = {
        userId: String(decoded.id),
        name: fullName,
        email: user?.email || "",
        avatar: user?.avatar || "default",
        role,
        activeFile: null,
        activeFolder: "",
      };
      collabWss.emit("connection", ws, req);
    });
  } catch (err) {
    socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
    socket.destroy();
  }
}

collabWss.on("connection", (ws) => {
  const wsId = ws.collabWorkspaceId;
  const uid = ws.collabUser?.userId;

  if (uid) {
    if (!userSockets.has(uid)) userSockets.set(uid, new Set());
    userSockets.get(uid).add(ws);
  }

  if (wsId) {
    if (!rooms.has(wsId)) {
      rooms.set(wsId, new Set());
    }
    rooms.get(wsId).add(ws);

    // Broadcast updated presence to everyone in the workspace
    broadcastToWorkspace(wsId, {
      type: "presence",
      users: getPresenceList(wsId),
    });
  }

  ws.on("message", (raw) => {
    try {
      const data = JSON.parse(raw.toString());
      if (!data || typeof data !== "object" || !wsId) return;

      if (data.type === "presence:update") {
        if (data.activeFile !== undefined) {
          ws.collabUser.activeFile = data.activeFile;
        }
        if (data.activeFolder !== undefined) {
          ws.collabUser.activeFolder = data.activeFolder;
        }
        broadcastToWorkspace(wsId, {
          type: "presence",
          users: getPresenceList(wsId),
        });
      } else if (data.type === "chat:typing") {
        broadcastToWorkspace(
          wsId,
          {
            type: "chat:typing",
            folderPath: data.folderPath || "",
            userId: ws.collabUser.userId,
            name: ws.collabUser.name,
            isTyping: Boolean(data.isTyping),
          },
          ws
        );
      } else if (data.type === "file:live-change") {
        broadcastToWorkspace(
          wsId,
          {
            type: "file:live-change",
            path: data.path,
            content: data.content,
            userId: ws.collabUser.userId,
            name: ws.collabUser.name,
          },
          ws
        );
      } else if (data.type === "file:updated") {
        broadcastToWorkspace(
          wsId,
          {
            type: "file:updated",
            path: data.path,
            userId: ws.collabUser.userId,
            name: ws.collabUser.name,
          },
          ws
        );
      } else if (data.type === "file:tree-changed") {
        broadcastToWorkspace(
          wsId,
          {
            type: "file:tree-changed",
            userId: ws.collabUser.userId,
            name: ws.collabUser.name,
          },
          ws
        );
      }
    } catch {
      // ignore malformed messages
    }
  });

  ws.on("close", () => {
    if (uid && userSockets.has(uid)) {
      const uSet = userSockets.get(uid);
      uSet.delete(ws);
      if (uSet.size === 0) userSockets.delete(uid);
    }

    if (wsId) {
      const room = rooms.get(wsId);
      if (room) {
        room.delete(ws);
        if (room.size === 0) {
          rooms.delete(wsId);
        } else {
          broadcastToWorkspace(wsId, {
            type: "presence",
            users: getPresenceList(wsId),
          });
        }
      }
    }
  });
});
