module.exports = {
  apps: [
    {
      name: "vocodeai-backend",
      script: "server.js",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "900M",
      env: {
        NODE_ENV: "production",
        PORT: 8000,
      },
    },
  ],
};
