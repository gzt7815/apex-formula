#!/usr/bin/env bash
set -euo pipefail

# A stalled font mirror must leave enough time for the real-time laps.
# Limit inactive transfers, not the duration of an active download.
if [[ -z "$(fc-list :lang=zh)" ]]; then
  apt=(sudo apt-get -o Acquire::Retries=2 -o Acquire::http::Timeout=20 -o Acquire::https::Timeout=20)
  install=(install -y --no-install-recommends fonts-noto-cjk)
  if ! "${apt[@]}" "${install[@]}"; then
    "${apt[@]}" -qq update
    "${apt[@]}" "${install[@]}"
  fi
fi
