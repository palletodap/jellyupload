#!/bin/bash
# Optional: lets JellyUpload show copy protected disc menus, and read copy protected titles that MakeMKV skips. Run it once on the JellyUpload machine:
#   wget -qO- https://raw.githubusercontent.com/palletodap/jellyupload/HEAD/dvdcss.sh | sudo bash
# It downloads libdvdcss from VideoLAN, the makers of VLC, and builds a small program that reads through it.
# Getting around copy protection is restricted in some countries. Check the rules where you live.
# To remove it again: sudo rm /usr/local/bin/jellyupload-dvdcss
set -euo pipefail

VERSION=1.4.3
SHA256=233cc92f5dc01c5d3a96f5b3582be7d5cee5a35a52d3a08158745d3d86070079
PROGRAM="${PROGRAM:-/usr/local/bin/jellyupload-dvdcss}"

main() {
  [ "$(id -u)" = 0 ] || { echo 'Run as root: put "sudo" in front of "bash".' >&2; exit 1; }
  echo 'Downloading and building libdvdcss ...'
  export DEBIAN_FRONTEND=noninteractive
  if ! command -v gcc make bzip2 curl >/dev/null || ! dpkg -s build-essential bzip2 curl >/dev/null 2>&1; then
    apt-get -o DPkg::Lock::Timeout=300 update -qq
    apt-get -o DPkg::Lock::Timeout=300 install -y -qq --no-install-recommends build-essential bzip2 ca-certificates curl >/dev/null
  fi
  work=$(mktemp -d)
  trap 'rm -rf "${work:?}"' EXIT
  cd "$work"
  curl -fsSL --retry 3 -o css.tar.bz2 "https://download.videolan.org/pub/libdvdcss/$VERSION/libdvdcss-$VERSION.tar.bz2"
  echo "$SHA256  css.tar.bz2" | sha256sum -c --quiet
  tar xjf css.tar.bz2
  (cd "libdvdcss-$VERSION" && ./configure --prefix="$work/lib" --disable-shared --enable-static --disable-doc && make -j"$(nproc)" install) > build.log 2>&1 ||
    { tail -n 20 build.log >&2; echo 'libdvdcss could not be built.' >&2; exit 1; }
  cat > reader.c <<'C'
/* Reads "start sector count" lines, where start is where the video file begins, and answers each with
   the number of sectors as four bytes, lowest first, and then the sectors. */
#include <stdio.h>
#include <stdlib.h>
#include <dvdcss/dvdcss.h>

/* install.sh builds the program again when it does not find this text in it. */
__attribute__((used)) static const char edition[] = "jellyupload-dvdcss edition 2";

int main(int argc, char **argv) {
  static unsigned char block[64 * DVDCSS_BLOCK_SIZE];
  char line[100];
  int start, sector, count, current = -1;
  dvdcss_t disc = argc == 2 ? dvdcss_open(argv[1]) : NULL;
  if (!disc) { fputs("The disc could not be opened\n", stderr); return 1; }
  while (fgets(line, sizeof line, stdin)) {
    int got = 0;
    if (sscanf(line, "%d %d %d", &start, &sector, &count) != 3 || start < 0 || sector < start || count < 1) return 2;
    if (count > 64) count = 64;
    /* One key covers the whole file. Asking for it at every seek (DVDCSS_SEEK_MPEG) makes the drive several times slower. */
    if (start != current) { dvdcss_seek(disc, start, DVDCSS_SEEK_KEY); current = start; }
    if (dvdcss_seek(disc, sector, DVDCSS_NOFLAGS) == sector) got = dvdcss_read(disc, block, count, DVDCSS_READ_DECRYPT);
    if (got < 0) got = 0;
    for (int i = 0; i < 4; i++) putchar(got >> (8 * i) & 255);
    fwrite(block, DVDCSS_BLOCK_SIZE, got, stdout);
    if (fflush(stdout)) return 3;
  }
  return dvdcss_close(disc);
}
C
  gcc -O2 -Wall -I"$work/lib/include" -o reader reader.c "$work/lib/lib/libdvdcss.a"
  install -m 755 reader "$PROGRAM"
  echo 'Ready. Press "Read again" at the drive in JellyUpload to use it.'
}

main "$@"
