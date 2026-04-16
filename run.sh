#!/usr/bin/env bash
# Run ChatSQL on the host (no Docker): opens two terminals — FastAPI :8000 and Next.js :3000.
#
# Prerequisites:
#   - PostgreSQL running and backend/.env configured (copy from backend/.env.example).
#   - Optional: frontend/.env.local from frontend/.env.example (set INTERNAL_API_URL=http://localhost:8000
#     if server-side routes cannot reach the API).
#   - Python 3.12+ and Node.js with npm.
#
# Environment:
#   CHATSQL_TERMINAL — force a terminal binary (e.g. gnome-terminal). Useful if the default fails.
#   CHATSQL_INLINE=1 — run backend and frontend in this shell (no new windows). Use from Cursor/SSH or
#     when you see a Rust-style "Input/output error" (EIO): that often comes from Alacritty failing when
#     spawned as x-terminal-emulator from an IDE terminal.
#
# New windows need a graphical session (DISPLAY / WAYLAND_DISPLAY); CHATSQL_INLINE does not.

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
VENV="$BACKEND/.venv"
INLINE="${CHATSQL_INLINE:-0}"

if [[ ! -f "$BACKEND/.env" ]]; then
  echo "Warning: $BACKEND/.env not found. Copy backend/.env.example and set DATABASE_URL (and API keys)." >&2
fi

if ! command -v python3 >/dev/null 2>&1; then
  echo "Error: python3 is required." >&2
  exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "Error: npm is required." >&2
  exit 1
fi

if [[ "$INLINE" != "1" && -z "${DISPLAY:-}" && -z "${WAYLAND_DISPLAY:-}" ]]; then
  echo "Error: No graphical session (DISPLAY or WAYLAND_DISPLAY). Cannot open new terminal windows." >&2
  echo "  Run: CHATSQL_INLINE=1 $0" >&2
  exit 1
fi

if [[ ! -d "$VENV" ]]; then
  python3 -m venv "$VENV"
fi
# shellcheck source=/dev/null
source "$VENV/bin/activate"
pip install -r "$BACKEND/requirements.txt"

if [[ ! -d "$FRONTEND/node_modules" ]]; then
  (cd "$FRONTEND" && npm install)
fi

HF_HOME="${HF_HOME:-$BACKEND/.cache/huggingface}"
VANNA_VECTOR_BACKEND="${VANNA_VECTOR_BACKEND:-chromadb}"
mkdir -p "$HF_HOME" "$BACKEND/.cache/chatsql/vanna_chroma"

# shellcheck disable=SC2016
backend_cmd=$(printf 'cd %q && source %q && export HF_HOME=%q && export VANNA_VECTOR_BACKEND=%q && mkdir -p %q %q && exec uvicorn main:app --host 0.0.0.0 --port 8000 --reload' \
  "$BACKEND" "$VENV/bin/activate" "$HF_HOME" "$VANNA_VECTOR_BACKEND" "$HF_HOME" "$BACKEND/.cache/chatsql/vanna_chroma")

frontend_cmd=$(printf 'cd %q && exec npm run dev -- --hostname 0.0.0.0 --port 3000' "$FRONTEND")

if [[ "$INLINE" == "1" ]]; then
  cleanup() {
    if [[ -n "${BACKEND_PID:-}" ]]; then kill "$BACKEND_PID" 2>/dev/null || true; fi
    if [[ -n "${FRONTEND_PID:-}" ]]; then kill "$FRONTEND_PID" 2>/dev/null || true; fi
  }
  trap cleanup EXIT INT TERM
  (
    cd "$BACKEND"
    exec uvicorn main:app --host 0.0.0.0 --port 8000 --reload
  ) &
  BACKEND_PID=$!
  (
    cd "$FRONTEND"
    exec npm run dev -- --hostname 0.0.0.0 --port 3000
  ) &
  FRONTEND_PID=$!
  echo "Running in this terminal: backend http://127.0.0.1:8000  |  frontend http://127.0.0.1:3000"
  wait "$BACKEND_PID" "$FRONTEND_PID"
  exit 0
fi

open_in_terminal() {
  local title=$1
  local inner=$2
  local term="${CHATSQL_TERMINAL:-}"

  if [[ -n "$term" ]] && ! command -v "$term" >/dev/null 2>&1; then
    echo "Error: CHATSQL_TERMINAL=$term not found in PATH." >&2
    exit 1
  fi

  run_with() {
    local bin=$1
    shift
    "$bin" "$@" &
  }

  if [[ -n "$term" ]]; then
    case "$term" in
      gnome-terminal)
        run_with gnome-terminal --title="$title" -- bash -c "$inner"
        ;;
      konsole)
        run_with konsole -p "tabtitle=$title" -e bash -c "$inner"
        ;;
      xfce4-terminal)
        run_with xfce4-terminal --title="$title" -e bash -c "$inner"
        ;;
      alacritty)
        run_with alacritty --title "$title" -e bash -c "$inner"
        ;;
      kitty)
        run_with kitty -T "$title" bash -c "$inner"
        ;;
      foot)
        run_with foot -T "$title" bash -c "$inner"
        ;;
      xterm)
        run_with xterm -T "$title" -e bash -c "$inner"
        ;;
      x-terminal-emulator)
        run_with x-terminal-emulator -T "$title" -e bash -c "$inner"
        ;;
      *)
        run_with "$term" bash -c "$inner"
        ;;
    esac
    return 0
  fi

  # Prefer gnome-terminal / konsole before x-terminal-emulator: the latter often points at Alacritty,
  # which can return EIO when launched from an IDE terminal.
  if command -v gnome-terminal >/dev/null 2>&1; then
    run_with gnome-terminal --title="$title" -- bash -c "$inner"
  elif command -v konsole >/dev/null 2>&1; then
    run_with konsole -p "tabtitle=$title" -e bash -c "$inner"
  elif command -v xfce4-terminal >/dev/null 2>&1; then
    run_with xfce4-terminal --title="$title" -e bash -c "$inner"
  elif command -v x-terminal-emulator >/dev/null 2>&1; then
    run_with x-terminal-emulator -T "$title" -e bash -c "$inner"
  elif command -v alacritty >/dev/null 2>&1; then
    run_with alacritty --title "$title" -e bash -c "$inner"
  elif command -v kitty >/dev/null 2>&1; then
    run_with kitty -T "$title" bash -c "$inner"
  elif command -v foot >/dev/null 2>&1; then
    run_with foot -T "$title" bash -c "$inner"
  elif command -v xterm >/dev/null 2>&1; then
    run_with xterm -T "$title" -e bash -c "$inner"
  else
    echo "Error: No supported terminal emulator found. Install gnome-terminal, konsole, or xfce4-terminal," >&2
    echo "  or run: CHATSQL_INLINE=1 $0" >&2
    exit 1
  fi
}

open_in_terminal "ChatSQL backend (uvicorn)" "$backend_cmd"
open_in_terminal "ChatSQL frontend (next dev)" "$frontend_cmd"

echo "Opened two terminals: backend http://127.0.0.1:8000  |  frontend http://127.0.0.1:3000"
