#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/home/usuario/programes AG/taula-de-dramaturg"
PYTHON_BIN="$APP_DIR/.tts-venv/bin/python"
SERVER_SCRIPT="$APP_DIR/server.py"
PORT=41735
HEALTH_URL="http://127.0.0.1:${PORT}/api/tts/health"
URL="http://localhost:${PORT}"

if [ ! -x "$PYTHON_BIN" ]; then
  PYTHON_BIN="$(which python3)"
fi

# Comprova si el servidor amb /api/tts/health ja està actiu al port fix
if ! python3 -c "import urllib.request; urllib.request.urlopen('${HEALTH_URL}', timeout=0.5).read()" 2>/dev/null; then
  # Si hi havia un servidor HTTP antic sense TTS al mateix port, el substituïm
  pkill -f "[h]ttp.server ${PORT}" 2>/dev/null || true
  sleep 0.2
  nohup "$PYTHON_BIN" "$SERVER_SCRIPT" >/dev/null 2>&1 &
  for _ in $(seq 1 40); do
    if python3 -c "import urllib.request; urllib.request.urlopen('${HEALTH_URL}', timeout=0.3).read()" 2>/dev/null; then
      break
    fi
    sleep 0.1
  done
fi

# Obre Google Chrome en mode finestra d'aplicació nativa (PWA) amb el perfil habitual
/usr/bin/google-chrome \
  --app="${URL}" \
  --class="taula-de-dramaturg" \
  >/dev/null 2>&1 &
