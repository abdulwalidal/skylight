#!/usr/bin/env bash
set -euo pipefail
export GDK_BACKEND=x11 WEBKIT_DISABLE_DMABUF_RENDERER=1
"$1" &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for _ in {1..60}; do
  kill -0 "$pid"
  if xwininfo -root -tree | grep -F '"Skylight"' >/dev/null; then exit 0; fi
  sleep 1
done
echo "Skylight did not open its X11 window" >&2
exit 1
