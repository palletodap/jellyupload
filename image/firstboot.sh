#!/bin/bash
# Installs JellyUpload the first time the machine starts, and then shows its address on the screen.
URL=https://raw.githubusercontent.com/palletodap/jellyupload/HEAD/install.sh
dmesg -n 1 # keep kernel messages off the screen
clear
echo 'Installing JellyUpload. This often takes 5 to 15 minutes.'
until wget -qO /run/jellyupload-install.sh "$URL" && bash /run/jellyupload-install.sh; do
  echo
  echo 'It did not work. Check that the network cable is connected. Trying again in 30 seconds.'
  sleep 30
done
cat > /etc/issue <<'ISSUE'

  JellyUpload is ready. Open one of these in a browser on another computer or phone:

      http://\4
      http://\n.local

  You can disconnect the screen and keyboard now. Leave this machine turned on.

ISSUE
systemctl disable --quiet jellyupload-firstboot.service
rm -f /etc/systemd/system/jellyupload-firstboot.service /usr/local/sbin/jellyupload-firstboot /run/jellyupload-install.sh
clear
