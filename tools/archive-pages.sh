#!/usr/bin/env bash
set -euo pipefail

MODE="${1:-dry-run}"

OFF_TOPIC=(
  snakes.html
  antivenom.html
  dogs.html
  blood.html
  india-health-projects.html
  internet-speed.html
  tourism.html
  routes.html
  pandals.html
  ray.html
  hostel.html
)

REDIRECTS=(
  audience.html
  digest-subscribe.html
  evidence.html
  live-intelligence.html
  map.html
  suggestions.html
)

move_group() {
  local dest="$1"
  shift
  for f in "$@"; do
    if [[ -e "$f" ]]; then
      if [[ "$MODE" == "--apply-safe" ]]; then
        mkdir -p "$dest"
        git mv "$f" "$dest/$f"
        echo "moved: $f -> $dest/$f"
      else
        echo "[dry-run] would move: $f -> $dest/$f"
      fi
    fi
  done
}

move_group "_archive/off-topic" "${OFF_TOPIC[@]}"
move_group "_archive/redirects" "${REDIRECTS[@]}"

if [[ "$MODE" != "--apply-safe" ]]; then
  echo ""
  echo "Dry run complete. No files were moved."
  echo "To move Stage 1 pages into _archive/ (reversible via git), run:"
  echo "  bash tools/archive-pages.sh --apply-safe"
fi
