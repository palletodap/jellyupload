#!/bin/sh
# Runs at the end of the Debian installation: sets up JellyMaker to be installed on the first start.
set -e
cp /jellymaker/firstboot.sh /target/usr/local/sbin/jellymaker-firstboot
chmod 755 /target/usr/local/sbin/jellymaker-firstboot
cat > /target/etc/systemd/system/jellymaker-firstboot.service <<'UNIT'
[Unit]
Description=Install JellyMaker
Wants=network-online.target
After=network-online.target
Before=getty@tty1.service

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/jellymaker-firstboot
StandardInput=tty
StandardOutput=tty
StandardError=tty
TTYPath=/dev/tty1
TTYReset=yes

[Install]
WantedBy=multi-user.target
UNIT
in-target systemctl enable jellymaker-firstboot.service
