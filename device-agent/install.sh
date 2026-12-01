#!/bin/sh
set -eu

if [ "$(id -u)" -ne 0 ]; then
  echo "Please run as root." >&2
  exit 1
fi

BASE_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
INSTALL_DIR=/opt/cocopi-agent
CONFIG_FILE=/etc/cocopi-agent.json

command -v python3 >/dev/null 2>&1 || {
  echo "python3 is required." >&2
  exit 1
}
command -v systemctl >/dev/null 2>&1 || {
  echo "systemd is required." >&2
  exit 1
}

install -d -m 755 "$INSTALL_DIR"
install -m 755 "$BASE_DIR/cocopi_agent.py" "$INSTALL_DIR/cocopi_agent.py"
install -m 644 "$BASE_DIR/cocopi-agent.service" /etc/systemd/system/cocopi-agent.service
install -m 600 "$BASE_DIR/config.example.json" /etc/cocopi-agent.json.example
install -m 600 "$BASE_DIR/config.minimal.example.json" /etc/cocopi-agent.minimal.json.example

if [ ! -f "$CONFIG_FILE" ]; then
  install -m 600 "$BASE_DIR/config.minimal.example.json" "$CONFIG_FILE"
  echo "Created $CONFIG_FILE."
  echo "Edit relay_url, then run this installer again."
  echo "device_id is generated automatically unless explicitly configured."
  exit 0
fi

chmod 600 "$CONFIG_FILE"
if grep -q "replace-with\\|your-school" "$CONFIG_FILE"; then
  echo "Please replace placeholder values in $CONFIG_FILE first." >&2
  exit 1
fi

systemctl daemon-reload
systemctl enable --now cocopi-agent
systemctl restart cocopi-agent

echo "cocopi-agent installed."
echo "Check status with: systemctl status cocopi-agent --no-pager"
echo "Check logs with:   journalctl -u cocopi-agent -f"
