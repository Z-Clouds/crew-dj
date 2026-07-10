#!/usr/bin/env bash
# ============================================================
# CrewDJ VPS bootstrap — Ubuntu 24.04, run as root.
# Installs Docker, firewall (SSH-only inbound), 1GB swap,
# then launches CrewDJ from /opt/crew-dj.
# Expects /opt/crew-dj/.env to exist (scp it up — never commit it).
# Usage: bash setup-vps.sh
# ============================================================
set -euo pipefail

echo "==> Updating system"
apt-get update -qq

echo "==> Installing Docker"
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh

echo "==> Firewall: SSH in, nothing else"
apt-get install -y -qq ufw
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw --force enable

echo "==> Adding 1GB swap (safety margin on 2GB boxes)"
if [ ! -f /swapfile ]; then
  fallocate -l 1G /swapfile && chmod 600 /swapfile
  mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> Fetching CrewDJ"
apt-get install -y -qq git
[ -d /opt/crew-dj ] || git clone https://github.com/Z-Clouds/crew-dj.git /opt/crew-dj
cd /opt/crew-dj && git pull -q

if [ ! -f /opt/crew-dj/.env ]; then
  echo "!! No .env found. From your local machine run:"
  echo "   scp ~/crew-dj/.env root@<server-ip>:/opt/crew-dj/.env"
  echo "   then re-run this script."
  exit 1
fi

echo "==> Launching CrewDJ"
docker compose up -d --build
docker compose ps
echo "==> Done. Logs: docker compose logs -f bot"
