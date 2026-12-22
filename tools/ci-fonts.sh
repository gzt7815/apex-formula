#!/usr/bin/env bash
set -euo pipefail

if [[ -n "$(fc-list :lang=zh)" ]]; then exit 0; fi

# A slow trickle can keep apt's inactivity timeout alive for a whole job.
# Limit just the download. No system install or interrupted dpkg transaction.
work=$(mktemp -d "${RUNNER_TEMP:?}/noto-XXXXXX")
cd "$work"
pkg=fonts-noto-cjk
if timeout -k 5s 75s apt-get -o Acquire::Retries=1 -o Acquire::http::Timeout=15 download "$pkg"; then
  files=("$pkg"_*.deb)
  package=${files[0]}
else
  echo "Runner mirror unavailable. Using the Ubuntu archive."
  info=$(apt-cache --no-all-versions show "$pkg")
  path=$(awk '$1=="Filename:" {print $2; exit}' <<< "$info")
  hash=$(awk '$1=="SHA256:" {print $2; exit}' <<< "$info")
  [[ "$path" == pool/*/*.deb && "$hash" =~ ^[[:xdigit:]]{64}$ ]]
  package=noto.deb
  curl -fSL --connect-timeout 12 --max-time 90 --retry 1 --retry-max-time 110 \
    "https://archive.ubuntu.com/ubuntu/$path" -o "$package"
  printf '%s  %s\n' "$hash" "$package" | sha256sum --check
fi

dpkg-deb --extract "$package" fonts
dest="$HOME/.local/share/fonts/apex"
mkdir -p "$dest"
cp -R fonts/usr/share/fonts/. "$dest/"
fc-cache -f "$dest"
[[ -n "$(fc-list :lang=zh)" ]]
