const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  isElectron: true,
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
  backendUrl: process.env.VOCODE_BACKEND_URL || "https://api.vocodeai.com",
  wsUrl: process.env.VOCODE_WS_URL || "wss://api.vocodeai.com",
});
