#!/bin/bash
# Installs or updates JellyUpload on Debian 13. Run the same line again to update.
#   wget -qO- https://raw.githubusercontent.com/palletodap/jellyupload/HEAD/install.sh | sudo bash
# MakeMKV is downloaded from makemkv.com and its license is accepted. Set MAKEMKV=no to skip it.
set -euo pipefail

SOURCE="${JELLYUPLOAD_SOURCE:-https://github.com/palletodap/jellyupload/archive/HEAD.tar.gz}"
APP=/opt/jellyupload
DATA=/var/lib/jellyupload
export MAKEMKV_VERSION=2.1.0
export MAKEMKV_OSS=352123e47030b2445817900f4553940935e973490831e5bae10dc724903f3161
export MAKEMKV_BIN=4f8b9d23bca6721193faf65be88acfa02513a7a683cb4deaf87cf17170c51b79

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }

build_makemkv() {
  set -euo pipefail
  cd "$1"
  local part
  for part in oss bin; do
    curl -fsSL --retry 3 -O "https://www.makemkv.com/download/makemkv-$part-$MAKEMKV_VERSION.tar.gz" ||
      curl -fsSL --retry 3 -O "https://www.makemkv.com/download/old/makemkv-$part-$MAKEMKV_VERSION.tar.gz"
  done
  echo "$MAKEMKV_OSS  makemkv-oss-$MAKEMKV_VERSION.tar.gz" | sha256sum -c --quiet
  echo "$MAKEMKV_BIN  makemkv-bin-$MAKEMKV_VERSION.tar.gz" | sha256sum -c --quiet
  tar xzf "makemkv-oss-$MAKEMKV_VERSION.tar.gz"
  tar xzf "makemkv-bin-$MAKEMKV_VERSION.tar.gz"
  (cd "makemkv-oss-$MAKEMKV_VERSION" && ./configure --disable-gui && make -j"$(nproc)" && make install)
  (cd "makemkv-bin-$MAKEMKV_VERSION" && mkdir -p tmp && echo accepted > tmp/eula_accepted && make && make install)
  ldconfig
}

main() {
  [ "$(id -u)" = 0 ] || { echo 'Run as root: put "sudo" in front of "bash".' >&2; exit 1; }
  command -v apt-get >/dev/null || { echo 'Debian is required.' >&2; exit 1; }
  # shellcheck disable=SC1091
  . /etc/os-release
  [ "${ID:-}:${VERSION_ID:-}" = debian:13 ] || echo "Warning: only tested on Debian 13, this is ${PRETTY_NAME:-unknown}."

  say '1/4 Installing packages'
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq --no-install-recommends ca-certificates curl nodejs npm ffmpeg mkvtoolnix eject avahi-daemon \
    build-essential pkg-config libssl-dev libexpat1-dev libavcodec-dev zlib1g-dev >/dev/null

  work=$(mktemp -d)
  trap 'rm -rf "${work:?}"' EXIT

  say '2/4 MakeMKV (takes a few minutes the first time)'
  local marker=/usr/local/share/jellyupload-makemkv note=''
  if [ "${MAKEMKV:-yes}" = no ]; then
    echo 'Skipped.'
  elif [ "$(cat "$marker" 2>/dev/null || true)" = "$MAKEMKV_VERSION" ]; then
    echo "Version $MAKEMKV_VERSION is already installed."
  elif mkdir "$work/makemkv" && bash -c "$(declare -f build_makemkv); build_makemkv \"\$1\"" _ "$work/makemkv" >/var/log/jellyupload-makemkv.log 2>&1; then
    echo "$MAKEMKV_VERSION" > "$marker"
    echo 'Ready.'
  else
    note='MakeMKV could not be installed, so ripping does not work yet. See /var/log/jellyupload-makemkv.log'
  fi

  say '3/4 JellyUpload'
  mkdir "$work/app"
  curl -fsSL --retry 3 "$SOURCE" | tar xz -C "$work/app" --strip-components=1
  (cd "$work/app" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --silent)
  id jellyupload >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin jellyupload
  usermod -aG cdrom jellyupload
  chmod 755 "$work/app"
  rm -rf "$APP.old"
  if [ -d "$APP" ]; then mv "$APP" "$APP.old"; fi
  mv "$work/app" "$APP"
  chown -R root:root "$APP"
  rm -rf "$APP.old"

  say '4/4 Automatic start'
  echo sg > /etc/modules-load.d/jellyupload.conf # MakeMKV talks to the drive through sg
  modprobe sg 2>/dev/null || true
  cat > /etc/systemd/system/jellyupload.service <<UNIT
[Unit]
Description=JellyUpload
Wants=network-online.target
After=network-online.target

[Service]
User=jellyupload
Environment=NODE_ENV=production PORT=80 DATA_DIR=$DATA
WorkingDirectory=$APP
ExecStart=/usr/bin/node src/server.js
StateDirectory=jellyupload
StateDirectoryMode=0700
AmbientCapabilities=CAP_NET_BIND_SERVICE
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=full
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload
  systemctl enable --quiet jellyupload avahi-daemon
  systemctl restart jellyupload
  systemctl start avahi-daemon || true

  local i
  for i in $(seq 20); do
    if curl -fs --noproxy '*' -o /dev/null http://localhost/; then
      say 'JellyUpload is running, and starts by itself after a reboot.'
      echo "Open  http://$(hostname -I | awk '{print $1}')  or  http://$(hostname).local"
      echo 'Choose the password right away: the first person to open the page sets it.'
      if [ -n "$note" ]; then echo "$note"; fi
      return
    fi
    sleep 1
  done
  echo 'JellyUpload did not start. See the error with: journalctl -u jellyupload -n 50' >&2
  exit 1
}

main "$@"
