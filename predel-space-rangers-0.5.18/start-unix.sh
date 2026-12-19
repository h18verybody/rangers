#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: Node.js 18 or newer is required."
  exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "ERROR: npm is required to install the WebSocket server dependency."
  exit 1
fi
if ! node -e "if (Number(process.versions.node.split('.')[0]) < 18) process.exit(1)"; then
  echo "ERROR: Node.js 18 or newer is required."
  exit 1
fi

WS_VERSION=""
if [ -f node_modules/ws/package.json ]; then
  WS_VERSION="$(node -p "require('./node_modules/ws/package.json').version" 2>/dev/null || true)"
fi
if [ "$WS_VERSION" != "8.23.2" ]; then
  echo "Installing pinned runtime dependencies..."
  npm install --omit=dev --no-audit --no-fund
fi

exec node server.js
