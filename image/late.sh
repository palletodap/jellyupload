#!/bin/sh
# Runs at the end of the Debian installation: sets up JellyUpload to be installed on the first start.
set -e
cp /jellyupload/firstboot.sh /target/usr/local/sbin/jellyupload-firstboot
chmod 755 /target/usr/local/sbin/jellyupload-firstboot
cat > /target/etc/systemd/system/jellyupload-firstboot.service <<'UNIT'
[Unit]
Description=Install JellyUpload
Wants=network-online.target
After=network-online.target
Before=getty@tty1.service

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/jellyupload-firstboot
StandardInput=tty
StandardOutput=tty
StandardError=tty
TTYPath=/dev/tty1
TTYReset=yes

[Install]
WantedBy=multi-user.target
UNIT
in-target systemctl enable jellyupload-firstboot.service
