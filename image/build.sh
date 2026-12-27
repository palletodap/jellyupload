#!/bin/bash
# Builds a USB image that installs Debian and JellyUpload: the official Debian installer with our answers added.
#   image/build.sh [output.iso]     needs: curl xorriso cpio gzip
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
out=$(realpath "${1:-jellyupload-usb.iso}")
base=https://cdimage.debian.org/debian-cd/current/amd64/iso-cd
cache=${CACHE:-${XDG_CACHE_HOME:-$HOME/.cache}/jellyupload}
work=$(mktemp -d)
trap 'rm -rf "${work:?}"' EXIT
mkdir -p "$cache"

curl -fsSL "$base/SHA256SUMS" | grep -E ' debian-13[0-9.]*-amd64-netinst\.iso$' > "$work/sums"
iso=$(awk '{print $2}' "$work/sums")
[ -f "$cache/$iso" ] || curl -fL -o "$cache/$iso" "$base/$iso"
(cd "$cache" && sha256sum -c "$work/sums")

# The answers are added to the installer's start-up file system.
mkdir -p "$work/add/jellyupload"
cp "$here/preseed.cfg" "$work/add/"
cp "$here/late.sh" "$here/firstboot.sh" "$work/add/jellyupload/"
(cd "$work/add" && find . | cpio -o -H newc -R 0:0 --quiet | gzip -9n) > "$work/add.gz"
for name in gtk text; do
  path=/install.amd/initrd.gz
  if [ "$name" = gtk ]; then path=/install.amd/gtk/initrd.gz; fi
  xorriso -osirrox on -indev "$cache/$iso" -extract "$path" "$work/$name.gz" 2>/dev/null
  chmod u+w "$work/$name.gz"
  cat "$work/add.gz" >> "$work/$name.gz"
done

cat > "$work/grub.cfg" <<'CFG'
if loadfont $prefix/font.pf2 ; then
  set gfxmode=1024x768,auto
  set gfxpayload=keep
  insmod all_video
  insmod gfxterm
  terminal_output gfxterm
fi
set timeout=-1
menuentry 'Install JellyUpload (erases the disk you choose)' {
  linux /install.amd/vmlinuz vga=788 --- quiet
  initrd /install.amd/gtk/initrd.gz
}
menuentry 'Install JellyUpload, simple text mode' {
  linux /install.amd/vmlinuz vga=788 --- quiet
  initrd /install.amd/initrd.gz
}
CFG
cat > "$work/isolinux.cfg" <<'CFG'
path
default vesamenu.c32
prompt 0
timeout 0
menu title JellyUpload
label gtk
  menu label Install JellyUpload (erases the disk you choose)
  menu default
  kernel /install.amd/vmlinuz
  append vga=788 initrd=/install.amd/gtk/initrd.gz --- quiet
label text
  menu label Install JellyUpload, simple text mode
  kernel /install.amd/vmlinuz
  append vga=788 initrd=/install.amd/initrd.gz --- quiet
CFG

rm -f "$out"
xorriso -indev "$cache/$iso" -outdev "$out" -boot_image any replay -volid JELLYUPLOAD \
  -map "$work/gtk.gz" /install.amd/gtk/initrd.gz -map "$work/text.gz" /install.amd/initrd.gz \
  -map "$work/grub.cfg" /boot/grub/grub.cfg -map "$work/isolinux.cfg" /isolinux/isolinux.cfg 2>&1 | tail -3
ls -lh "$out"
sha256sum "$out"
