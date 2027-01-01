# Installation guide

From an empty PC to your first ripped DVD, step by step. You do not need to know Linux.

The ready-made USB stick installs both Debian and JellyMaker and asks only three questions. If you would rather install Debian yourself, see [the manual way](#the-manual-way).

**Contents:** [What you need](#what-you-need) · [1. Make the USB stick](#1-make-the-usb-stick) · [2. Start the PC from the stick](#2-start-the-pc-from-the-stick) · [3. Answer three questions](#3-answer-three-questions) · [4. Set it up](#4-set-it-up) · [5. Rip your first DVD](#5-rip-your-first-dvd) · [Connect with SSH](#connect-with-ssh) · [Later](#later) · [The manual way](#the-manual-way) · [Problems](#problems)

> [!CAUTION]
> JellyMaker is vibe-coded: an AI has written it, and no independent developer has gone through the code. Use a spare PC, and keep a backup of what you cannot do without. [Read more](../README.md#install)

## What you need

- **A spare 64-bit PC** for JellyMaker, called *the upload machine* below. **Everything on it will be erased**, so copy anything you want to keep first.
- **A network cable** from the upload machine to your router. Wi-Fi can work, but a cable is easier to set up and faster.
- **A USB stick** of 2 GB or more. It will be erased too.
- **A screen and a keyboard** for the upload machine, only while installing.
- **Your normal computer**, on the same home network.
- **A DVD drive**, if you want to rip DVDs. One is enough. With several drives connected, they rip at the same time. For more than two, use a USB hub with its own power supply.

![A small office PC with one or two USB DVD drives connected to it, more drives on a USB hub with its own power supply, and a phone that shows the page](setup.svg)

## 1. Make the USB stick

On your normal computer:

1. Download `jellymaker-usb.iso` from the newest release under [Releases](https://github.com/palletodap/jellymaker/releases). It is about 760 MB.
2. Download and open [balenaEtcher](https://etcher.balena.io).
3. Choose **Flash from file** and pick the file.
4. Choose **Select target** and pick your USB stick. Check that it really is the stick.
5. Press **Flash!** and wait until it is done. If Windows offers to format the stick afterwards, say no.

**Label the stick.** It is an installer: it can erase a PC, though never before you have chosen a disk and answered Yes.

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
4. Choose **Install JellyMaker** and press Enter.

## 3. Answer three questions

1. **Keyboard:** choose your own, so the password is typed correctly.
2. **Password:** choose one for the upload machine itself, and type it twice. **Write it down.** You need it if you ever connect with SSH. The username is `jelly`.
3. **Disk:** choose **Guided - use entire disk**, and then the disk inside the PC, not the USB stick; check the size. Then answer **Yes** to write the changes. **This erases the disk.**

The rest runs by itself. When it says the installation is complete, remove the USB stick and press **Continue**.

The PC restarts and installs JellyMaker, which often takes 5 to 15 minutes. If it says **It did not work** once at the beginning, just wait; it tries again by itself. It is done when the screen says **JellyMaker is ready** and shows its address. You can now disconnect the screen and keyboard, and leave the machine turned on.

## 4. Set it up

Open the address in a browser on your normal computer or phone, for example `http://192.168.1.50`. `http://jellymaker.local` works on most devices too, or `http://jellyupload.local` if the machine was installed before the program changed its name. Write `http`, not `https`.

**Choose a password right away.** The first person to open the page sets it. Then open each of these under **Settings**, and press **Save changes** when you are done. What is missing is marked:

1. **Connection:** where your Jellyfin movies and shows are.
   - *On another machine or a NAS:* choose **Server over SFTP** and enter the same address, username and password as in FileZilla or another SFTP program. The port is usually 22. You can use a private SSH key instead of the password, under **Advanced**.
   - Press **Test connection**.
2. **Libraries:** the folders your Jellyfin libraries use. Press **Browse** to pick each one. Press **Add library** if you have more, such as kids' movies or anime. Finish with **Test folders**.
3. **Titles:** the key that lets JellyMaker look up titles and posters. It is free:
   - [Create a user at TMDB](https://www.themoviedb.org/signup) and log in.
   - Open [Settings, API](https://www.themoviedb.org/settings/api) and ask for a key for personal use.
   - Copy the **API key** into JellyMaker and press **Test TMDB**.
   - Below it you choose how folders and episode files are named. What is chosen from the start works well with Jellyfin.
4. **DVD:** connect the drive to the upload machine. It appears in the list after a few seconds.
   - Follow the link next to **MakeMKV key**, and copy the key into the field.
   - Press **Test drive**.
   - Put your audio and subtitle languages in the order you prefer.
5. **Jellyfin** (optional): lets JellyMaker ask Jellyfin to scan the libraries that got something new, when everything has been sent, and lets **Library** show which films a browser can play as they are.
   - In Jellyfin, open **Dashboard**, **API Keys** and create a key. Enter it with the address, for example `http://192.168.1.20:8096`, and press **Test Jellyfin**.
   - JellyMaker makes the preview images for Jellyfin's timeline. To use them, turn on trickplay, **Save trickplay images next to media** and **Extract trickplay images during the library scan** for each library in Jellyfin. Without the last one they first show up after Jellyfin's nightly trickplay task.

## 5. Rip your first DVD

Start with a movie; it is easier than a TV show.

1. Insert the disc. After a little while it appears on **Home**. The drive goes quiet when everything has been read, and starts again when you rip.
2. Press **Check and rip**, and check the title. If it is wrong, press **Wrong title?** and search.
3. If something on the disc is already on your server, it says so. Press **Skip it** to leave it out, or rip it anyway.
4. Choose **As on the disc** to save everything unchanged, or **My preferences** to follow your languages and file type under **Settings, Workflow**. To change them for this disc, press **More choices**.
5. Press **Rip and send**. Choose **Only rip** if you want to look at it before it is sent.
6. **Home** shows how far it is and the time left, and the ring in the bar shows how far everything is. The disc is ejected when it has been ripped. Insert the next one; the rest continues in the background. With more drives you can start the next disc right away.

**TV shows:** check the season and the first episode, and press **Number all**. **Show disc menu** shows the menu of the disc and which title each button plays, which often tells which episode is which. Let the menu play for a moment if the names are not there at once. Choose **Only rip** the first time, as **Rip and send** sends each episode as soon as it is ripped. When an episode has been ripped, press **Open** or **Check and send** on **Home**, and its play button, to see whether the number is right: the player shows what TMDB writes about it and the other episodes, and **It is this one** changes the number.

**Extra material:** tick the title and choose its **Type**. *Special* is for the ones TMDB knows. The others, such as *Behind the scenes*, only need a name, and Jellyfin shows them on the page of the movie or show. Clips under 10 minutes appear when you press **Show short titles**.

**Many discs?** When you have tried a few, turn on **Hands-free** under **Discs and files**. Then you only insert discs, and look through them later.

The [user guide](guide.md) explains everything else.

## Connect with SSH

You only need this for troubleshooting. SSH lets you type commands on the upload machine from your normal computer, so you can copy and paste.

1. Open a terminal on your normal computer:
   - **Windows:** press Start, type `terminal` and open **Terminal**. On older versions, open **PowerShell**.
   - **Mac:** press Cmd + Space, type `terminal` and open **Terminal**.
   - **Linux:** open your terminal program.
2. Type this with the address of **your** machine, and press Enter. The username is `jelly`, or the one you chose if you installed Debian yourself:

   ```bash
   ssh jelly@192.168.1.50
   ```

3. The first time, it asks whether you want to continue connecting. Type `yes` and press Enter.
4. Type your password for the upload machine and press Enter. Again, nothing is shown while you type.

When the line starts with something like `jelly@jellymaker:~$`, you are connected. Everything you type now happens on the upload machine.

## Copy protected discs

Optional. MakeMKV takes care of copy protected movies by itself, but two things need more:

- **The picture of the disc menu.** Without it, JellyMaker only shows where the buttons are and which title each one plays, which is often enough.
- **Titles that MakeMKV skips.** JellyMaker reads those by itself, and cannot open protected ones without help.

If you need it, [connect with SSH](#connect-with-ssh) and run this once:

```bash
wget -qO- https://raw.githubusercontent.com/palletodap/jellymaker/HEAD/dvdcss.sh | sudo bash
```

It adds libdvdcss from VideoLAN, the makers of VLC. Getting around copy protection is restricted in some countries, so check the rules where you live. Press **Read again** at the drive afterwards. It is kept, and renewed when needed, when you update. To remove it, type `sudo rm /usr/local/bin/jellyupload-dvdcss`.

Some discs may still not open, for example when the region of the drive does not match the disc.

## Later

JellyMaker starts by itself whenever the machine is turned on.

**Update:** open **Settings**, **System** and press **Update now**. It updates both JellyMaker and Debian, and your settings are kept. If it asks for a restart afterwards, press **Restart machine**. It cannot update during a rip, or while a film is being made playable. Press pause next to the ring first if more are waiting.

If the page does not open, [connect with SSH](#connect-with-ssh) and run this instead:

```bash
wget -qO- https://raw.githubusercontent.com/palletodap/jellymaker/HEAD/install.sh | sudo bash
```

**Turn the machine off** properly: open **Settings**, **System** and press **Shut down**. With **Turn off when idle** it does so by itself when it has not been used for the time you choose, but never during a rip, or while something is being sent or made playable. Press the power button on the machine to turn it on again.

**Keep the same address:** your router can give the machine a new address some day. Look for *DHCP reservation* or *static lease* in the router's settings to give it a fixed one.

## The manual way

Use the ordinary Debian installer if you want to choose everything yourself. Download it from [debian.org/download](https://www.debian.org/download), put it on the stick as in step 1, start the PC from it as in step 2, and choose **Graphical install**.

### Install Debian

Answer the questions like this. If a question is not listed here, keep the suggested answer.

| Question | Answer |
| --- | --- |
| Language, location, keyboard | Your own. The names below are from the English version |
| Hostname | `jellymaker` |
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

When it says the installation is complete, remove the USB stick and press **Continue**. The PC restarts and ends at a black screen with the text `jellymaker login:`. That is how it should look.

### Find the address

1. On the upload machine, type your username and press Enter, then your password and Enter. **Nothing is shown while you type the password.** That is normal.
2. Type this and press Enter:

   ```bash
   hostname -I
   ```

3. Write down the first number, for example `192.168.1.50`. That is the address of the upload machine.

You no longer need its screen and keyboard. Leave the machine turned on.

### Install JellyMaker

1. [Connect with SSH](#connect-with-ssh).
2. Copy this line, paste it into the terminal and press Enter. In Windows you paste with a right-click or Ctrl + Shift + V, on a Mac with Cmd + V.

   ```bash
   wget -qO- https://raw.githubusercontent.com/palletodap/jellymaker/HEAD/install.sh | sudo bash
   ```

3. Type your password if it asks for it.
4. Wait. It installs everything, including [PP-OCR](https://github.com/PaddlePaddle/PaddleOCR) and [Tesseract](https://github.com/tesseract-ocr/tesseract), which read subtitles, and [MakeMKV](https://www.makemkv.com) for DVDs, and accepts the MakeMKV license for you. It often takes 5 to 15 minutes, depending on the PC and your connection.

It ends with **JellyMaker is running** and an address. You can then type `exit` and close the terminal.

Continue with [Set it up](#4-set-it-up).

## Problems

| Problem | Try this |
| --- | --- |
| The PC does not start from the USB stick | Try another USB port, and press the boot menu key sooner. If needed, turn on USB boot in the BIOS, which often opens with F1, F2 or Del |
| The installer finds no network | Check the cable, and use a cable instead of Wi-Fi |
| The screen keeps saying **It did not work** | The machine has no internet. Check the network cable and the router; it tries again by itself |
| `hostname -I` shows nothing | The network cable is not connected, or the router does not answer. Check it, and restart the machine |
| `Connection timed out` with SSH | Check the address, that the machine is on, and that both are on the same network, not a guest network |
| `Connection refused` with SSH | **SSH server** was not ticked. Log in on the machine itself and run `sudo apt install openssh-server` |
| `Permission denied` with SSH | Check the username and password for the upload machine. Capital letters matter |
| `REMOTE HOST IDENTIFICATION HAS CHANGED` | Normal if you have just reinstalled Debian. Run `ssh-keygen -R 192.168.1.50` on your normal computer with your own address, and try again |
| `is not in the sudoers file` or `sudo: command not found` | A root password was set while installing Debian yourself. The easiest fix is to install again and leave it empty |
| The page does not open | Use `http://` and the number address. Then run `sudo systemctl restart jellyupload` on the machine |
| The server's SSH key has changed | Normal if the server was reinstalled. Otherwise find out why first. Turn on **Forget the server key** under **Settings, Connection, Advanced**, and save |
| The drive keeps saying *Reading* | Press **Eject** or open the tray. Wipe the disc from the middle outwards, put it back, or try it in another drive |
| The DVD drive is not found | Try another USB port directly on the machine, not through a hub without its own power supply |
| Something else | Run `sudo journalctl -u jellyupload -n 50`, and [open an issue](https://github.com/palletodap/jellymaker/issues) with what it says. Remove private details first |
