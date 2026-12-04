import { getWsUrl } from "../config/apiConfig";

export function connectTerminal(userId, workspaceId) {
  const socket = new WebSocket(getWsUrl("/ws/terminal"));

  socket.onopen = () => {
    console.log("Terminal connected");

    socket.send(
      JSON.stringify({
        type: "create",
        userId,
        workspaceId,
      })
    );
  };

  socket.onmessage = (event) => {
    console.log("Message from server:", event.data);
  };

  socket.onerror = (error) => {
    console.error("WebSocket error:", error);
  };

  socket.onclose = () => {
    console.log("Terminal disconnected");
  };

  return socket;
}