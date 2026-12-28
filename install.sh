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
  apt-get -o DPkg::Lock::Timeout=300 update -qq
  apt-get -o DPkg::Lock::Timeout=300 install -y -qq --no-install-recommends ca-certificates curl nodejs npm ffmpeg mkvtoolnix eject avahi-daemon \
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
  curl -fsSL --retry 3 -o "$work/app.tar.gz" "$SOURCE"
  tar xzf "$work/app.tar.gz" -C "$work/app" --strip-components=1
  gzip -dc "$work/app.tar.gz" 2>/dev/null | head -c 1024 | grep -aoE 'comment=[0-9a-f]{40}' | cut -d= -f2 > "$work/app/VERSION" || true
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
  # The Update button: the app may only leave a request; this fixed script does the work as root.
  cat > /usr/local/sbin/jellyupload-update.new <<'SCRIPT'
#!/bin/bash
# Started by jellyupload-update.path when the web UI asks for an update, a restart or to turn off.
main() {
  local data=/var/lib/jellyupload results=/var/lib/jellyupload-update debian=ok
  if [ -e "$data/request-restart" ]; then
    local what
    what=$(cat "$data/request-restart")
    rm -f "$data/request-restart" "$data/request-update"
    if [ "$what" = poweroff ]; then systemctl poweroff; else systemctl reboot; fi
    return
  fi
  mkdir -p -m 755 "$results"
  exec > "$results/log" 2>&1
  echo "failed $(date +%s)" > "$results/status" # until it has succeeded
  rm -f "$data/request-update"
  export DEBIAN_FRONTEND=noninteractive HOME=/root
  echo '0/4 Updating Debian'
  { apt-get -o DPkg::Lock::Timeout=300 update -qq &&
    apt-get -o DPkg::Lock::Timeout=300 -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold full-upgrade -y -qq; } || debian=failed
  if curl -fsSL --retry 3 -o /run/jellyupload-install.sh "https://raw.githubusercontent.com/palletodap/jellyupload/HEAD/install.sh" &&
    bash /run/jellyupload-install.sh; then
    if [ "$debian" = ok ]; then echo "done $(date +%s)"; else echo "partial $(date +%s)"; fi > "$results/status"
  fi
  rm -f /run/jellyupload-install.sh
}
main
exit
SCRIPT
  chmod 755 /usr/local/sbin/jellyupload-update.new
  mv /usr/local/sbin/jellyupload-update.new /usr/local/sbin/jellyupload-update # a running copy keeps the old file
  cat > /etc/systemd/system/jellyupload-update.service <<'UNIT'
[Unit]
Description=Update JellyUpload and Debian

[Service]
Type=oneshot
RuntimeDirectory=jellyupload-update
ExecStart=/usr/local/sbin/jellyupload-update
UNIT
  cat > /etc/systemd/system/jellyupload-update.path <<UNIT
[Unit]
Description=Update JellyUpload when the web UI asks for it

[Path]
PathExists=$DATA/request-update
PathExists=$DATA/request-restart

[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload
  systemctl enable --quiet jellyupload avahi-daemon
  systemctl enable --quiet --now jellyupload-update.path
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
