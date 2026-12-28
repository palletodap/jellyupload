# JellyUpload

**Turn a spare computer into a dedicated upload machine for your [Jellyfin](https://jellyfin.org) library.**

JellyUpload is made for working through a whole shelf of DVDs. Put a small PC in a corner, connect one or more DVD drives, and control it all from a web page on your computer or phone: insert a disc, check the title, press **Rip**, and move on to the next one. Movies and shows end up on your server with the right names and in the right folders. Video files you already have can be added the same way.

![JellyUpload showing a DVD being ripped, with episode names filled in](docs/ripping.png)

## Why?

Jellyfin finds posters, descriptions and episodes only when files and folders are named the way it expects. Doing that by hand usually means an SFTP program such as FileZilla, looking up titles and years, creating folders and renaming every episode. JellyUpload does it for you:

| By hand | With JellyUpload |
| --- | --- |
| Look up the title, year and id | Found automatically on TMDB, or with a quick search |
| Create folders and rename files | Done for you, and existing folders are reused |
| Keep the computer on while files are sent | Close the browser once the file is received; the rest runs in the background |
| Start over when the connection drops | Continues where it left off |
| Rip a DVD, then work out which episode is which | Insert the disc, check the suggestion, press **Rip** |

## The upload machine

JellyUpload is meant to have a computer of its own that is always on, such as an old ThinkCentre or another small PC. It needs no screen or keyboard once it is installed.

Working through a pile of DVDs looks like this:

1. Insert a disc. It is read, and the title and episodes are suggested.
2. Check the suggestion, turn on **Upload when ripped**, and press **Rip and upload**.
3. The disc is ejected when it has been ripped. Insert the next one while the last is still uploading.

Each drive rips one disc at a time. Files can go to as many movie and show libraries as you have. Your Jellyfin server can be another machine or a NAS you reach over SFTP, or the files can be saved in a folder on the same machine. There are no accounts and no cloud: everything runs on your own network and is set up in the browser.

## How it works

1. **Add** files or folders in the browser, or insert a DVD.
2. **Check** the title, season and episode. They are read from the file name or disc and looked up on TMDB. If it is unsure, search by title, or paste an IMDb or TMDB link.
3. **Upload.** The file is sent over SFTP, or to a local folder, and appears in the library only when it is complete. Jellyfin can be asked to scan afterwards.

JellyUpload also makes the preview images for Jellyfin's timeline (trickplay), so your server does not have to. For each library in Jellyfin, turn on trickplay, *Save trickplay images next to media* and *Extract trickplay images during the library scan*. Without the last one, Jellyfin does not notice the images until its nightly trickplay task. Keep the width at 320 and the tiles at 10 x 10, which are the defaults. Press **Show timeline images** in the list to see them, before the upload or for as long as the local copy is kept. On the server they are in a folder ending in `.trickplay` next to the video. You can turn it off under **Settings, Jellyfin**.

`Home.Alone.2.1992.1080p.mkv` and `the.bear.s02e03.mkv` become:

```
movies/Home Alone 2 - Lost in New York (1992)/Home Alone 2 - Lost in New York (1992).mkv
shows/The Bear (2022) [tmdbid-136315]/Season 02/The Bear (2022) S02E03 - Sundae.mkv
```

![Upload page with files ready for review](docs/upload.png)

## Install

**Easiest: the ready-made USB stick.** It installs Debian and JellyUpload on a spare PC and asks only for keyboard, password and disk. Follow the [step-by-step guide](docs/install.md); you do not need to know Linux.

**Already have a machine with [Debian 13](https://www.debian.org/download)** (64-bit)? Run this:

```bash
wget -qO- https://raw.githubusercontent.com/palletodap/jellyupload/HEAD/install.sh | sudo bash
```

Open the address shown at the end and **choose a password right away**: the first person to open the page sets it. Then fill in **Settings**. You need a free [TMDB API key](https://www.themoviedb.org/settings/api) to look up titles.

JellyUpload starts by itself after a reboot. **Settings, System** shows the disk space, how the machine is doing, and whether there is a new version. **Update now** also updates Debian; settings and queue are kept.

**Saving power:** under **Settings, System** you can press **Shut down**, or let the machine turn itself off when it has not been used for a while. It never does that during a rip or an upload, or while someone is logged in over SSH, and the page warns five minutes before. Titles waiting for you are kept. Press the power button on the machine to use it again.

The line also installs [MakeMKV](https://www.makemkv.com) for DVDs and accepts its license. To leave it out, use `sudo MAKEMKV=no bash`.

## DVDs

Connect a DVD drive to the JellyUpload machine. It is found by itself and shown by name under **Settings, DVD**. Enter your MakeMKV key there and press **Test drive**. 

**Several drives at once:** a stack of discs goes faster with two or three cheap USB drives. Each drive has its own box under **Upload** and rips on its own, so you change the disc in one while the others keep working. Connect the drives directly to the machine, or through a hub with its own power supply, and expect up to 9 GB of disk space for each disc until it has been uploaded. **Eject** shows which box belongs to which drive. Fold a disc to one line to get an overview: it shows how much has been ripped and uploaded, and whether something needs you. With more than one disc, it folds by itself when you press **Rip**. If you only want one of them used, pick it under **Settings, DVD**.

- **Nothing is ripped until you say so.** The disc is read and everything is prepared; you press **Rip**. Turn on **Upload when ripped** to have each title uploaded as soon as it is ripped, while the rest of the disc is still being ripped. You can turn it on or off during the rip.
- **One go.** The disc is opened once and the titles are ripped one after another. Audio and subtitles are sorted while the next title is being ripped.
- **The drive rests.** When the disc has been read, the motor stops. It starts again when you press **Rip** or **Read again**, so a disc can stay in the drive without noise. **Eject** also works while the disc is being read, and is hidden while the tray is open.
- **Nothing is ripped twice.** Before you press **Rip**, JellyUpload looks on the server and marks the movies and episodes that are already there. Episodes are recognized by their season and episode number, whatever the files are called. Press **Skip them** to leave them out, or rip them anyway.
- **Edit while it rips.** Title, season and episode can be changed at any time before the upload. With **Upload when ripped** on, that means before the title has been ripped.
- **TV shows:** a disc does not say which episodes it holds. Enter the first one and number the rest in order. Look out for the warning when a length does not match TMDB.
- **The disc's own menu:** press **Show disc menu** to see it, with every button marked with the title it plays. If the menu says *Episode 32* and the mark says *Title 3*, you know. Pick the episode right below. A menu that moves is played as a video, which you can pause and drag back and forth when the text fades in late. Text that a DVD player only shows on the selected button is shown on all of them. **Show titles** hides the marks if they cover something. On some discs the picture is copy protected and only the buttons can be shown, unless you [add support for it](docs/install.md#copy-protected-disc-menus).
  <img src="docs/menu.png" alt="A disc menu where each button is marked with its title" width="510">
- **Still not sure which episode it is?** Press the play button when it has been ripped. Jump around with the timeline and the images, read what TMDB says about each episode, and press **It is this one** at the right one.
- **Discs that list an episode twice:** many discs also hold one long title with everything, or the same episodes again. Those are left unticked.
- **Specials and extra material:** choose the type of each title. *Special* gives you the specials TMDB has for the show, which Jellyfin keeps as season 0. For anything TMDB does not have, choose *Extra*, *Behind the scenes*, *Deleted scene*, *Interview*, *Featurette* or *Trailer* and type a name. It goes in a folder of that kind, and Jellyfin shows it on the page of the movie or show. Nothing extra is ticked for you, and titles under 10 minutes are behind **Show short titles**.
- **Audio and subtitles:** choose your languages in order of preference. The first one on the disc becomes the default. Other languages can be kept or removed. Before each rip you can untick the audio and subtitles you do not want from that disc, such as a commentary.
- **Scratched discs:** a warning is shown when the drive had trouble reading a title, so you can watch it before the upload.
- **Stop at any time.** You are asked whether to keep the titles that are already ripped.

<img src="docs/player.jpg" alt="The player with timeline, images and buttons" width="510">

<sub>Film in the picture: Big Buck Bunny, (c) Blender Foundation, [peach.blender.org](https://peach.blender.org), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).</sub>

![Drives and language priorities for DVDs](docs/dvd-settings.png)

Copying protected discs is restricted in many countries, even discs you own. Check the rules where you live.

## Good to know

- The page uses plain HTTP. Use it on your home network or through a VPN, never open to the internet.
- The SFTP password and API keys are stored unencrypted in `/var/lib/jellyupload/settings.json`, readable only by the service and root.
- Finished files are deleted from the JellyUpload machine right away. Under **Settings, Local copies** you can keep them longer. A DVD often takes 4-8 GB.
- Episode titles in the file names are optional: turn them off under **Settings, Titles**. Jellyfin goes by the season and episode number and finds the title itself.
- Existing files are never overwritten without asking.
- During a rip, the read speed of the drive and the time left are shown. The speed changes along the way: drives are slowest near the middle of the disc, which is the start and, on discs with two layers, also the end. Scratches slow them down too. The log has the average for each title.
- **Transfers** shows the upload speed and the time left. A gigabit cable all the way gives up to about 110 MB/s, and a 100 Mbit cable or switch about 11 MB/s.
- If you closed the browser during an upload, add the same file again to continue.
- Unfinished files are kept in a `.jellyupload` folder inside the movie and show folders.
- Log: `journalctl -u jellyupload`
- Forgotten password: stop the service with `sudo systemctl stop jellyupload`, change `"auth"` to `null` in `settings.json`, start it again and choose a new one.

## Development

Requires Node.js 20 or newer. The page opens on port 8080 and data is kept in `data/`.

```bash
npm ci
npm start
npm test
```

`image/build.sh` builds the USB image: the official Debian installer with the answers in `image/preseed.cfg` added.

This product uses the TMDB API but is not endorsed or certified by TMDB.

## License

[MIT](LICENSE). MakeMKV is separate software with its own license.
