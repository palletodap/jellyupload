#!/bin/bash
# Installs or updates JellyMaker on Debian 13. Run the same line again to update.
#   wget -qO- https://raw.githubusercontent.com/palletodap/jellymaker/HEAD/install.sh | sudo bash
# MakeMKV is downloaded from makemkv.com and its license is accepted. Set MAKEMKV=no to skip it.
set -euo pipefail

SOURCE="${JELLYMAKER_SOURCE:-https://github.com/palletodap/jellymaker/archive/HEAD.tar.gz}"
APP=/opt/jellymaker
DATA=/var/lib/jellymaker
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

# The program was called JellyUpload until January 2027. An installation from then is moved to the new name: first what is
# moved while the new version is made ready, then the rest in a moment, and the leftovers when all has gone well.
# Nothing is copied or deleted on the way, and it goes on from where it was if it is run again.
old_installation() { id jellyupload >/dev/null 2>&1 || [ -e /etc/systemd/system/jellyupload.service ] || [ -d /var/lib/jellyupload ]; }
move_old() { if [ -e "$1" ] && [ ! -L "$1" ] && [ ! -e "$2" ]; then mv -T "$1" "$2"; fi; }
move_user() {
  if id jellymaker >/dev/null 2>&1; then
    if [ -d "$DATA" ]; then chown -R jellymaker: "$DATA"; fi
  elif id jellyupload >/dev/null 2>&1; then
    usermod -l jellymaker -d "$DATA" jellyupload && groupmod -n jellymaker jellyupload
  fi
}
move_installation() {
  local at
  echo 'Moving everything to the new name'
  systemctl disable --quiet --now jellyupload-update.path jellyupload-disk.path 2>/dev/null || true
  systemctl stop jellyupload 2>/dev/null || true
  # Extra disks are connected again under the new name by the program.
  for at in /media/jellyupload/*/; do
    [ -d "$at" ] || continue
    while mountpoint -q "$at"; do umount "$at" || umount -l "$at" || break; done
    rmdir "$at" || true
  done
  if ! { move_old /var/lib/jellyupload "$DATA" && move_user; }; then
    if [ -d "$DATA" ] && [ ! -e /var/lib/jellyupload ] && id jellyupload >/dev/null 2>&1; then mv -T "$DATA" /var/lib/jellyupload; fi
    systemctl enable --quiet --now jellyupload-update.path jellyupload-disk.path || true
    systemctl start jellyupload || true
    echo 'The old installation could not be moved. It works as before' >&2
    return 1
  fi
  systemctl disable --quiet jellyupload 2>/dev/null || true
  move_old /var/lib/jellyupload-update /var/lib/jellymaker-update
  # When the old Update button started this, its script is still running, and will write how it went in the old place.
  if [ -e /run/jellyupload-update ]; then
    ln -sfnT /var/lib/jellymaker-update /var/lib/jellyupload-update
    mkdir -p -m 755 /run/jellymaker-update # the page shows that the update is running
  fi
}
remove_old() {
  while [ -e /run/jellyupload-update ]; do sleep 1; done # the old script
  rmdir /run/jellymaker-update
  rm -rf /opt/jellyupload /opt/jellyupload.old /run/jellyupload-disk
  rm -f /etc/systemd/system/jellyupload{,-update,-disk}.{service,path} /usr/local/sbin/jellyupload-{update,disk} /etc/modules-load.d/jellyupload.conf
  if [ -L /var/lib/jellyupload-update ]; then rm /var/lib/jellyupload-update; fi
  rmdir /media/jellyupload
  systemctl daemon-reload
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
  apt-get -o DPkg::Lock::Timeout=300 install -y -qq --no-install-recommends ca-certificates curl nodejs npm ffmpeg mkvtoolnix eject exfatprogs fdisk avahi-daemon \
    tesseract-ocr tesseract-ocr-{dan,eng,nor,swe,fin,isl,deu,fra,spa,ita,nld} \
    build-essential pkg-config libssl-dev libexpat1-dev libavcodec-dev zlib1g-dev >/dev/null

  work=$(mktemp -d)
  trap 'rm -rf "${work:?}"' EXIT

  say '2/4 MakeMKV (takes a few minutes the first time)'
  local marker=/usr/local/share/jellymaker-makemkv note=''
  move_old /usr/local/share/jellyupload-makemkv "$marker"
  move_old /var/log/jellyupload-makemkv.log /var/log/jellymaker-makemkv.log
  if [ "${MAKEMKV:-yes}" = no ]; then
    echo 'Skipped.'
  elif [ "$(cat "$marker" 2>/dev/null || true)" = "$MAKEMKV_VERSION" ]; then
    echo "Version $MAKEMKV_VERSION is already installed."
  elif mkdir "$work/makemkv" && bash -c "$(declare -f build_makemkv); build_makemkv \"\$1\"" _ "$work/makemkv" >/var/log/jellymaker-makemkv.log 2>&1; then
    echo "$MAKEMKV_VERSION" > "$marker"
    echo 'Ready.'
  else
    note='MakeMKV could not be installed, so ripping does not work yet. See /var/log/jellymaker-makemkv.log'
  fi

  say '3/4 JellyMaker'
  mkdir "$work/app"
  curl -fsSL --retry 3 -o "$work/app.tar.gz" "$SOURCE"
  tar xzf "$work/app.tar.gz" -C "$work/app" --strip-components=1
  gzip -dc "$work/app.tar.gz" 2>/dev/null | head -c 1024 | grep -aoE 'comment=[0-9a-f]{40}' | cut -d= -f2 > "$work/app/VERSION" || true
  (cd "$work/app" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --silent)
  # The program that reads subtitles comes with files for other systems too, which take a lot of space.
  rm -rf "$work"/app/node_modules/onnxruntime-node/bin/napi-v*/{darwin,win32}
  if old_installation; then move_installation; fi
  id jellymaker >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin jellymaker
  usermod -aG cdrom jellymaker
  chmod 755 "$work/app"
  rm -rf "$APP.old"
  if [ -d "$APP" ]; then mv "$APP" "$APP.old"; fi
  mv "$work/app" "$APP"
  chown -R root:root "$APP"
  rm -rf "$APP.old"
  # Those who have added support for copy protected discs get the new edition of it too.
  local reader=/usr/local/bin/jellymaker-dvdcss
  move_old /usr/local/bin/jellyupload-dvdcss "$reader"
  if [ -x "$reader" ] && ! grep -aqF "$(grep -oE 'jellymaker-dvdcss edition [0-9]+' "$APP/dvdcss.sh")" "$reader"; then
    bash "$APP/dvdcss.sh" </dev/null || note="${note:+$note. }Support for copy protected discs could not be updated, and works as before"
  fi

  say '4/4 Automatic start'
  echo sg > /etc/modules-load.d/jellymaker.conf # MakeMKV talks to the drive through sg
  modprobe sg 2>/dev/null || true
  cat > /etc/systemd/system/jellymaker.service <<UNIT
[Unit]
Description=JellyMaker
Wants=network-online.target
After=network-online.target

[Service]
User=jellymaker
Environment=NODE_ENV=production PORT=80 DATA_DIR=$DATA
WorkingDirectory=$APP
ExecStart=/usr/bin/node src/server.js
StateDirectory=jellymaker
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
  cat > /usr/local/sbin/jellymaker-update.new <<'SCRIPT'
#!/bin/bash
# Started by jellymaker-update.path when the web UI asks for an update, a restart or to turn off.
main() {
  local data=/var/lib/jellymaker results=/var/lib/jellymaker-update debian=ok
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
  if curl -fsSL --retry 3 -o /run/jellymaker-install.sh "https://raw.githubusercontent.com/palletodap/jellymaker/HEAD/install.sh" &&
    bash /run/jellymaker-install.sh; then
    if [ "$debian" = ok ]; then echo "done $(date +%s)"; else echo "partial $(date +%s)"; fi > "$results/status"
  fi
  rm -f /run/jellymaker-install.sh
}
main
exit
SCRIPT
  chmod 755 /usr/local/sbin/jellymaker-update.new
  mv /usr/local/sbin/jellymaker-update.new /usr/local/sbin/jellymaker-update # a running copy keeps the old file
  cat > /etc/systemd/system/jellymaker-update.service <<'UNIT'
[Unit]
Description=Update JellyMaker and Debian

[Service]
Type=oneshot
RuntimeDirectory=jellymaker-update
ExecStart=/usr/local/sbin/jellymaker-update
UNIT
  cat > /etc/systemd/system/jellymaker-update.path <<UNIT
[Unit]
Description=Update JellyMaker when the web UI asks for it

[Path]
PathExists=$DATA/request-update
PathExists=$DATA/request-restart

[Install]
WantedBy=multi-user.target
UNIT
  # Other disks to keep rips on: the app asks for one by its ID, and this script connects or disconnects it.
  cat > /usr/local/sbin/jellymaker-disk.new <<'SCRIPT'
#!/bin/bash
# Started by jellymaker-disk.path when the web UI asks to use another disk. Nothing on the disk is changed,
# except that it gets a folder called JellyMaker. Only `format` erases, and it refuses any disk that is in use,
# or that is not exactly as it was when the user was shown what is on it.
main() {
  local request=/var/lib/jellymaker/request-disk base=/media/jellymaker what= id= token= seen= answer
  read -r what id token seen < "$request"
  rm -f "$request"
  [[ $token =~ ^[0-9]{1,20}$ && $id =~ ^[0-9A-Za-z-]{3,64}$ ]] || return
  case $what in
    look|format) answer=$(erase "$what" "$id" "$seen" 2>/dev/null) ;;
    *) answer=$(work "$what" "$base/$id" "$id") # what goes wrong is in the journal ;;
  esac
  echo "$token ${answer:-The disk could not be used}" > /run/jellymaker-disk/answer.new
  chmod 644 /run/jellymaker-disk/answer.new
  mv /run/jellymaker-disk/answer.new /run/jellymaker-disk/answer
}
work() {
  local at=$2 id=$3 device type options=nosuid,nodev,noexec,noatime owner problem= whole=/run/jellymaker-disk/whole
  if [ "$1" = disconnect ]; then
    sync -f "$at"
    if mountpoint -q "$at" && ! umount "$at"; then echo 'The disk is in use. Try again in a moment'; return; fi
    rmdir "$at"
    echo ok
    return
  fi
  [ "$1" = connect ] || return
  while mountpoint -q "$at"; do umount -l "$at" || return; done # left from a disk that was pulled out
  device=$(blkid -U "$id") || { echo 'The disk is not there'; return; }
  if findmnt -rn -S "$device" >/dev/null; then echo 'The disk is used by something else on this machine'; return; fi
  type=$(blkid -o value -s TYPE "$device")
  owner=uid=$(id -u jellymaker),gid=$(id -g jellymaker)
  case $type in
    ext4|xfs|btrfs) ;;
    exfat) options+=,$owner,umask=077 ;;
    ntfs) type=ntfs3; options+=,$owner,umask=077 ;;
    *) echo 'JellyMaker cannot use this format'; return ;;
  esac
  # Only the folder JellyMaker is shown to the app: the rest of the disk is none of its business, and may be closed to it.
  mkdir -p "$whole" "$at"
  if ! mount -t "$type" -o "$options" "$device" "$whole"; then
    rmdir "$whole" "$at"
    if [ "$type" = ntfs3 ]; then echo 'Windows did not finish with the disk. Connect it to Windows, choose Eject, and try again'; else echo 'The disk could not be opened. It may need a repair on another computer'; fi
    return
  fi
  if findmnt -no OPTIONS "$whole" | grep -qE '^ro(,|$)'; then problem='The disk is write protected, or has errors'
  elif [ -d "$whole/JellyUpload" ] && [ ! -L "$whole/JellyUpload" ] && [ ! -e "$whole/JellyMaker" ] && ! mv -T "$whole/JellyUpload" "$whole/JellyMaker"; then problem='The folder JellyUpload could not get its new name, JellyMaker'
  elif [ -L "$whole/JellyMaker" ] || ! mkdir -p "$whole/JellyMaker"; then problem='The folder JellyMaker could not be made on the disk. It may be full'
  elif [ "$type" != exfat ] && ! chown jellymaker: "$whole/JellyMaker"; then problem='The disk cannot be written to'
  elif ! mount --bind "$whole/JellyMaker" "$at"; then problem='The disk could not be connected'
  elif ! setpriv --reuid=jellymaker --regid=jellymaker --clear-groups test -w "$at"; then problem='The disk cannot be written to'; umount "$at"; fi
  umount "$whole" # the folder stays connected
  rmdir "$whole"
  if [ "$problem" ]; then rmdir "$at"; echo "$problem"; else echo ok; fi
}
# look: tells what is on a disk. format: erases it and makes it exFAT.
erase() {
  local disk=/dev/$2 print part parts type at=/run/jellymaker-disk/look
  [[ $2 =~ ^(sd[a-z]{1,3}|nvme[0-9]{1,3}n[0-9]{1,3}|mmcblk[0-9]{1,3})$ && -b $disk && $(lsblk -dno TYPE "$disk") = disk ]] || { echo 'The disk is not there'; return; }
  # In use: mounted, swap, or part of something bigger, such as RAID, LVM or encryption.
  if lsblk -nro MOUNTPOINTS "$disk" | grep -q . || lsblk -nro TYPE "$disk" | grep -qvE '^(disk|part)$' ||
    lsblk -nro FSTYPE "$disk" | grep -qE '_member$|^crypto_|^swap$'; then echo 'The disk is used by something else and cannot be formatted'; return; fi
  if [ "$(lsblk -dnro RO "$disk")" != 0 ]; then echo 'The disk is write protected'; return; fi
  print=$(lsblk -bnro NAME,SIZE,MODEL,SERIAL,FSTYPE,UUID,PARTUUID "$disk" | sha256sum | cut -d' ' -f1)
  if [ "$1" = look ]; then
    echo ok
    echo "print $print"
    mkdir -p "$at"
    while read -r part type; do
      [ -n "$type" ] || continue
      if mount -o ro,nosuid,nodev,noexec "$part" "$at"; then
        echo "used $(df -B1 --output=used "$at" | tail -1)"
        LC_ALL=C.UTF-8 ls -Aq "$at" | head -200 | sed 's/^/file /'
        umount "$at" || umount -l "$at"
      else
        echo "unknown $type"
      fi
    done < <(lsblk -nrpo NAME,FSTYPE "$disk")
    rmdir "$at"
    return
  fi
  if [ "$print" != "$3" ]; then echo 'The disk is not the same as before. Nothing was erased'; return; fi
  # One partition of the kind that Windows and Mac also use.
  if ! echo 'type=EBD0A0A2-B9E5-4433-87C0-68B6B72699C7' | sfdisk --quiet --label gpt --wipe always --wipe-partitions always "$disk" >/dev/null; then echo 'The disk could not be formatted'; return; fi
  udevadm settle -t 20
  parts=$(lsblk -nrpo NAME,TYPE "$disk" | awk '$2 == "part" {print $1}')
  if [[ $parts != /dev/* || $parts = *$'\n'* ]] || ! mkfs.exfat -L JellyMaker "$parts" >/dev/null; then echo 'The disk could not be formatted'; return; fi
  sync
  udevadm trigger --settle "$parts"
  echo ok
}
main
exit
SCRIPT
  chmod 755 /usr/local/sbin/jellymaker-disk.new
  mv /usr/local/sbin/jellymaker-disk.new /usr/local/sbin/jellymaker-disk
  cat > /etc/systemd/system/jellymaker-disk.service <<'UNIT'
[Unit]
Description=Connect or disconnect a disk for JellyMaker
StartLimitIntervalSec=0

[Service]
Type=oneshot
RuntimeDirectory=jellymaker-disk
RuntimeDirectoryPreserve=yes
ExecStart=/usr/local/sbin/jellymaker-disk
UNIT
  cat > /etc/systemd/system/jellymaker-disk.path <<UNIT
[Unit]
Description=Connect a disk when JellyMaker asks for it

[Path]
PathExists=$DATA/request-disk

[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload
  systemctl enable --quiet jellymaker avahi-daemon
  systemctl enable --quiet --now jellymaker-update.path jellymaker-disk.path
  systemctl restart jellymaker
  systemctl start avahi-daemon || true

  local i
  for i in $(seq 20); do
    if curl -fs --noproxy '*' -o /dev/null http://localhost/; then
      if [ -e /opt/jellyupload ] || [ -e /etc/systemd/system/jellyupload.service ]; then
        # On its own, as it waits for the old script, which waits for this one.
        systemd-run --quiet --collect bash -c "$(declare -f remove_old); remove_old" || true
      fi
      say 'JellyMaker is running, and starts by itself after a reboot.'
      echo "Open  http://$(hostname -I | awk '{print $1}')  or  http://$(hostname).local"
      echo 'Choose the password right away: the first person to open the page sets it.'
      if [ -n "$note" ]; then echo "$note"; fi
      return
    fi
    sleep 1
  done
  echo 'JellyMaker did not start. See the error with: journalctl -u jellymaker -n 50' >&2
  exit 1
}

main "$@"
