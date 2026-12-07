#!/usr/bin/env bash
set -euo pipefail

echo "=== Vocodeai Backend: Ubuntu 24.04 Setup (AWS EC2 / VPS) ==="

# 1. Update packages
sudo apt-get update -y
sudo apt-get upgrade -y

# 2. Add 2 GB swap if not already present (prevents OOM on 1-2 GB RAM instances)
if [ ! -f /swapfile ]; then
  echo "Creating 2G swapfile..."
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
fi

# 3. Install base tools + build dependencies (needed for node-pty)
sudo apt-get install -y curl git build-essential python3 nginx certbot python3-certbot-nginx redis-server

# 4. Enable Redis
sudo systemctl enable --now redis-server

# 5. Install Node.js 22 LTS
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

# 6. Install Docker (for dockerode sandboxes)
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER"
fi

# 7. Install PM2 globally
sudo npm install -g pm2

echo "=== Setup complete! ==="
echo "IMPORTANT: Log out and log back in (or run 'newgrp docker') so Docker permissions take effect."
