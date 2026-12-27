# Installation guide

From an empty PC to your first ripped DVD, step by step. You do not need to know Linux. You copy two commands in total; the rest is done in a browser.

**Contents:** [What you need](#what-you-need) · [1. Make the USB stick](#1-make-the-usb-stick) · [2. Start the PC from the stick](#2-start-the-pc-from-the-stick) · [3. Install Debian](#3-install-debian) · [4. Find the address](#4-find-the-address) · [5. Connect with SSH](#5-connect-with-ssh) · [6. Install JellyUpload](#6-install-jellyupload) · [7. Set it up](#7-set-it-up) · [8. Rip your first DVD](#8-rip-your-first-dvd) · [Later](#later) · [Problems](#problems)

## What you need

- **A spare 64-bit PC** for JellyUpload, called *the upload machine* below. **Everything on it will be erased**, so copy anything you want to keep first.
- **A network cable** from the upload machine to your router. Wi-Fi can work, but a cable is easier to set up and faster.
- **A USB stick** of 2 GB or more. It will be erased too.
- **A screen and a keyboard** for the upload machine, only while installing.
- **Your normal computer**, on the same home network.
- **A DVD drive**, if you want to rip DVDs.

## 1. Make the USB stick

On your normal computer:

1. Open [debian.org/download](https://www.debian.org/download). The download starts by itself. The file has a name like `debian-13.8.0-amd64-netinst.iso`.
2. Download and open [balenaEtcher](https://etcher.balena.io).
3. Choose **Flash from file** and pick the Debian file.
4. Choose **Select target** and pick your USB stick. Check that it really is the stick.
5. Press **Flash!** and wait until it is done. If Windows offers to format the stick afterwards, say no.

## 2. Start the PC from the stick

1. Connect screen, keyboard, network cable and USB stick to the upload machine.
2. Turn it on and press the boot menu key again and again right away:

   | Make | Key |
   | --- | --- |
   | Lenovo | F12 |
   | Dell | F12 |
   | HP | F9, or Esc and then F9 |
   | Others | Often F8, F10, F11 or F12 |

3. Pick the USB stick from the list. If it is shown twice, choose the one with **UEFI** in its name.
4. Choose **Graphical install**.

## 3. Install Debian

Answer the questions like this. If a question is not listed here, keep the suggested answer.

| Question | Answer |
| --- | --- |
| Language, location, keyboard | Your own. The names below are from the English version |
| Hostname | `jellyupload` |
| Domain name | Leave it empty |
| **Root password** | **Leave both fields empty** and continue. Your own user can then install programs |
| Full name | Anything |
| Username | A short name in lower case, for example `anna`. **Write it down** |
| Password | Choose one. **Write it down** |
| Partitioning method | **Guided - use entire disk** |
| Disk | The disk inside the PC, not the USB stick. Check the size |
| Partitioning scheme | **All files in one partition** |
| Finish partitioning and write changes to disk | Choose it, then answer **Yes**. This erases the disk |
| Scan extra installation media | **No** |
| Debian archive mirror | Your country, and the suggested server |
| HTTP proxy | Leave it empty |
| Package usage survey | As you like |
| **Software selection** | Tick only **SSH server** and **standard system utilities**. Untick the desktop and everything else |
| Install the GRUB boot loader | **Yes**, on the disk inside the PC |

When it says the installation is complete, remove the USB stick and press **Continue**. The PC restarts and ends at a black screen with the text `jellyupload login:`. That is how it should look.

## 4. Find the address

1. On the upload machine, type your username and press Enter, then your password and Enter. **Nothing is shown while you type the password.** That is normal.
2. Type this and press Enter:

   ```bash
   hostname -I
   ```

3. Write down the first number, for example `192.168.1.50`. That is the address of the upload machine.

You no longer need its screen and keyboard. Leave the machine turned on.

## 5. Connect with SSH

SSH lets you type commands on the upload machine from your normal computer, so you can copy and paste.

1. Open a terminal on your normal computer:
   - **Windows:** press Start, type `terminal` and open **Terminal**. On older versions, open **PowerShell**.
   - **Mac:** press Cmd + Space, type `terminal` and open **Terminal**.
   - **Linux:** open your terminal program.
2. Type this with **your own username and address**, and press Enter:

   ```bash
   ssh anna@192.168.1.50
   ```

3. The first time, it asks whether you want to continue connecting. Type `yes` and press Enter.
4. Type your password for the upload machine and press Enter. Again, nothing is shown while you type.

When the line starts with something like `anna@jellyupload:~$`, you are connected. Everything you type now happens on the upload machine.

## 6. Install JellyUpload

1. Copy this line, paste it into the terminal and press Enter. In Windows you paste with a right-click or Ctrl + Shift + V, on a Mac with Cmd + V.

   ```bash
   wget -qO- https://raw.githubusercontent.com/palletodap/jellyupload/HEAD/install.sh | sudo bash
   ```

2. Type your password if it asks for it.
3. Wait. It installs everything, including [MakeMKV](https://www.makemkv.com) for DVDs, and accepts the MakeMKV license for you. It often takes 5 to 15 minutes, depending on the PC and your connection.

It ends with **JellyUpload is running** and an address. You can then type `exit` and close the terminal.

## 7. Set it up

Open the address in a browser on your normal computer or phone, for example `http://192.168.1.50`. `http://jellyupload.local` works on most devices too. Write `http`, not `https`.

**Choose a password right away.** The first person to open the page sets it. Then go through **Settings** and press **Save changes** when you are done:

1. **Connection:** where your Jellyfin movies and shows are.
   - *On another machine or a NAS:* choose **Server over SFTP** and enter the same address, username and password as in FileZilla or another SFTP program. The port is usually 22.
   - Press **Browse** to pick the movie folder and the show folder.
   - Press **Test connection**.
2. **Titles:** the key that lets JellyUpload look up titles and posters. It is free:
   - [Create a user at TMDB](https://www.themoviedb.org/signup) and log in.
   - Open [Settings, API](https://www.themoviedb.org/settings/api) and ask for a key for personal use.
   - Copy the **API key** into JellyUpload and press **Test TMDB**.
3. **DVD:** connect the drive to the upload machine. It appears in the list after a few seconds.
   - Follow the link next to **MakeMKV key**, and copy the key into the field.
   - Press **Test drive**.
   - Put your audio and subtitle languages in the order you prefer.
4. **Jellyfin** (optional): lets JellyUpload ask Jellyfin to scan the library when an upload is done.

## 8. Rip your first DVD

Start with a movie; it is easier than a TV show.

1. Go to **Upload** and insert the disc. After a little while it appears under **Ready for review**.
2. Check the title. If it is wrong, press **Change title** and search.
3. Turn on **Upload when ripped** and press **Rip and upload**.
4. The disc is ejected when it has been ripped. Insert the next one; the upload continues in the background.

## Later

JellyUpload starts by itself whenever the machine is turned on.

**Update JellyUpload:** connect with SSH as in step 5, and run the line from step 6 again. Your settings are kept.

**Update Debian**, for example once a month:

```bash
sudo apt update && sudo apt full-upgrade
```

**Turn the machine off** properly:

```bash
sudo poweroff
```

**Keep the same address:** your router can give the machine a new address some day. Look for *DHCP reservation* or *static lease* in the router's settings to give it a fixed one.

## Problems

| Problem | Try this |
| --- | --- |
| The PC does not start from the USB stick | Try another USB port, and press the boot menu key sooner. If needed, turn on USB boot in the BIOS, which often opens with F1, F2 or Del |
| The installer finds no network | Check the cable, and use a cable instead of Wi-Fi |
| `hostname -I` shows nothing | The network cable is not connected, or the router does not answer. Check it, and restart the machine |
| `Connection timed out` with SSH | Check the address, that the machine is on, and that both are on the same network, not a guest network |
| `Connection refused` with SSH | **SSH server** was not ticked. Log in on the machine itself and run `sudo apt install openssh-server` |
| `Permission denied` with SSH | Check the username and password for the upload machine. Capital letters matter |
| `REMOTE HOST IDENTIFICATION HAS CHANGED` | Normal if you have just reinstalled Debian. Run `ssh-keygen -R 192.168.1.50` on your normal computer with your own address, and try again |
| `is not in the sudoers file` or `sudo: command not found` | A root password was set in step 3. The easiest fix is to install Debian again and leave it empty |
| The page does not open | Use `http://` and the number address. Then run `sudo systemctl restart jellyupload` on the machine |
| The DVD drive is not found | Try another USB port directly on the machine, not through a hub |
| Something else | Run `sudo journalctl -u jellyupload -n 50`, and [open an issue](https://github.com/palletodap/jellyupload/issues) with what it says. Remove private details first |
