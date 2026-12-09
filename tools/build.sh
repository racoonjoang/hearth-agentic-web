#!/bin/sh
# Build and check all four published networks.
#
#   SKILL_DIR=../agentic-web-ref/skills/agentify-website ./tools/build.sh
#
# Run from the project root (the folder that holds index.html). The build writes each
# <network>.network.json, agent-mcp.json, .well-known/ and bridge/ from the .hocon and the
# manifest; --check then re-reads them and fails on anything stale or missing.
set -e

ROOT=$(cd "$(dirname "$0")/.." && pwd)
SKILL_DIR=${SKILL_DIR:-"$ROOT/../agentic-web-ref/skills/agentify-website"}
BUILD="$SKILL_DIR/scripts/build_network.mjs"

if [ ! -f "$BUILD" ]; then
  echo "build_network.mjs not found. Set SKILL_DIR to the agentify-website skill folder." >&2
  exit 1
fi

status=0
for entry in ".:hearth_desk" "clinic:clinic_desk" "pharmacy:pharmacy_desk" "insurer:insurer_desk"; do
  dir=${entry%%:*}
  network=${entry##*:}
  echo "=== $network ($dir)"
  if (cd "$ROOT/$dir" && node "$BUILD" "$network.hocon" --manifest agent-manifest.json >/dev/null \
      && node "$BUILD" "$network.hocon" --manifest agent-manifest.json --check | tail -3); then
    echo "OK  $network"
  else
    echo "FAIL $network" >&2
    status=1
  fi
done
exit $status
