#!/usr/bin/env bash
# One-time setup for a fresh Ubuntu VM (Oracle Cloud Always Free, Ampere A1 or x86).
# Run as the default "ubuntu" user:
#   curl -fsSL https://raw.githubusercontent.com/Asttr0/impeccable-board/main/deploy/setup-vm.sh | bash
# Optional: SITE_ADDRESS=myboard.duckdns.org before "bash" to use your own hostname.
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/Asttr0/impeccable-board.git}"
APP_DIR="${APP_DIR:-/opt/impeccable-board}"

echo "==> Installing Docker"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sudo sh
fi
sudo usermod -aG docker "$USER"
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq git iptables-persistent >/dev/null

echo "==> Opening ports 80 and 443 in the VM firewall"
# Oracle's Ubuntu images reject everything but SSH in iptables, on top of the cloud security list.
for port in 80 443; do
  sudo iptables -C INPUT -p tcp --dport "$port" -j ACCEPT 2>/dev/null \
    || sudo iptables -I INPUT -p tcp -m state --state NEW --dport "$port" -j ACCEPT
done
sudo iptables -C INPUT -p udp --dport 443 -j ACCEPT 2>/dev/null \
  || sudo iptables -I INPUT -p udp --dport 443 -j ACCEPT
sudo netfilter-persistent save >/dev/null 2>&1 || true

# Small VMs (1 GB) need swap to build the frontend and the WAR.
if [ "$(awk '/MemTotal/ {print $2}' /proc/meminfo)" -lt 3000000 ] && ! swapon --show | grep -q .; then
  echo "==> Adding 4 GB swap"
  sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile
  sudo mkswap /swapfile >/dev/null && sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

echo "==> Getting the code"
if [ ! -d "$APP_DIR/.git" ]; then
  sudo mkdir -p "$APP_DIR" && sudo chown "$USER:$USER" "$APP_DIR"
  git clone --quiet "$REPO_URL" "$APP_DIR"
fi
cd "$APP_DIR"

if [ ! -f .env ]; then
  if [ -z "${SITE_ADDRESS:-}" ]; then
    ip="$(curl -fsS https://api.ipify.org || curl -fsS https://ifconfig.me)"
    SITE_ADDRESS="${ip//./-}.sslip.io"
  fi
  {
    echo "SITE_ADDRESS=$SITE_ADDRESS"
    echo "DB_PASSWORD=$(openssl rand -hex 24)"
  } > .env
  chmod 600 .env
  echo "==> Wrote .env (SITE_ADDRESS=$SITE_ADDRESS)"
fi

echo "==> For GitHub secret DEPLOY_KNOWN_HOSTS (pins this server's SSH key):"
echo "$(curl -fsS https://api.ipify.org) $(cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub)"

echo "==> Building and starting (first build takes a few minutes)"
sg docker -c "bash deploy/deploy.sh"
