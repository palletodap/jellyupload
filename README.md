<p align="center"><img src="public/icon.svg" alt="" width="112"></p>

# JellyMaker: DVD ripper for Jellyfin

**Turns your shelf of DVDs into a [Jellyfin](https://jellyfin.org) library.** Insert a disc, and it is ripped, named, converted and uploaded.

Put an old PC in a corner, plug in a DVD drive, and run it all from your browser or phone. Insert a disc, check the title, press **Rip and send**. JellyMaker finds the right names, makes the folders and sends everything to your server. Video files you already have can be added the same way.

[**Install it**](#install) · [Features](#features) · [Installation guide](docs/install.md) · [User guide](docs/guide.md)

<p align="center"><img src="docs/how.svg" alt="A disc goes from a shelf of DVDs into JellyMaker, is ripped and gets its name, goes to the Jellyfin server, and turns up on the TV. The drive opens and asks for a new DVD. Then more drives are added, Hands-free is turned on, and three discs at a time go by themselves. One title is not found, so that movie waits until the right one is chosen on the phone, while the drives keep on ripping. It goes on until the shelf is empty. A phone shows how far it is" width="840"></p>

## How it works

1. **Insert a disc**, or drop video files on the page.
2. **Check the suggestion.** Title, year and episodes are looked up for you.
3. **Press Rip and send.** When the disc pops out, insert the next one. The rest carries on in the background.

<p align="center"><img src="docs/home.png" alt="The front page: what there is for you to do, what is being worked on step by step, and a ring that shows how far everything is" width="720"></p>

Jellyfin only finds posters and episodes when files are named the way it expects. JellyMaker does that part:

| You have | Jellyfin gets |
| --- | --- |
| `Home.Alone.2.1992.1080p.mkv` | `Home Alone 2 - Lost in New York (1992)/Home Alone 2 - Lost in New York (1992).mkv` |
| `the.bear.s02e03.mkv` | `The Bear (2022) [tmdbid-136315]/Season 02/The Bear (2022) S02E03 - Sundae.mkv` |
| A DVD called `THE_BEAR_S2_D1` | One file for each episode, named the same way |

## Features

**Easy to follow**
- **One list of what needs you.** The rest takes care of itself.
- **A ring that shows how far everything is**, and when it is done. Each title shows its steps: rip, make playable, send. [Finding your way](docs/guide.md#finding-your-way)

**Get through the pile**
- **Hands-free.** Feed the drives all day and look through it in the evening. Scratched discs are tried again, and end up in a list so you can clean them.
- **Room for more.** See about how many DVDs there is space for. Small disk? Plug in a USB disk and choose it under **Settings, Storage**. It can be formatted right there, after a clear warning. [More about disks](docs/guide.md#a-bigger-disk)
- **Several drives at once.** Each one rips on its own, and the front page shows how far they all are.
- **Sends while it rips.** Each episode is sent as soon as it is ready.
- **Nothing twice.** You are told before the rip if a movie or episode is already on your server.

**Get the episodes right**
- **See the disc's own menu**, with each button marked with the title it plays. It can be opened after the rip too, so the drive keeps going and you pick the episodes when you like.
- **Finds hidden movies.** Some discs are made so that a movie is skipped. JellyMaker can read it anyway.
- **Watch what you ripped** in the browser, next to what TMDB says about the episode.
- **Get a warning** when the length does not match the episode you picked.

<p align="center"><img src="docs/shows.svg" alt="Discs with a TV show are ripped one after the other, and wait on the page. One is opened when there is time: its own menu is shown, and every button is marked with the title it plays. The right episode is picked for each title, and all four are named, sent and turn up in the right place in Jellyfin. Meanwhile the drive keeps on ripping" width="840"></p>

<p align="center">
  <img src="docs/menu.png" alt="A disc menu where each button is marked with the title it plays" width="400">
  <img src="docs/player.jpg" alt="The player with timeline, images and buttons" width="400">
</p>

**Play it in a browser (beta)**
- **Make your library play everywhere.** Browsers cannot play the video on a DVD. See which ones need it, as Jellyfin knows what is in each file. Tick a film, a season or a whole show, and get MP4 files that play without Jellyfin having to convert them. New discs can be made that way from the start. Choose your usual way once, and change it for any film, also while it is being worked on. [How it works](docs/guide.md#make-it-play-everywhere-beta)
- **Subtitles become text.** The small pictures on a DVD are read by a model that runs on your own machine, in 11 languages. What it was not sure about is shown next to the picture from the disc, so you can correct it. [More about subtitles](docs/guide.md#subtitles-as-text)
- **See the difference.** Compare the original and the copy with a slider.
- **You keep the original** until you delete it yourself, also when a copy takes its place.
- **Made for DVDs**, and not tested with Blu-ray.

<p align="center">
  <img src="docs/compare.png" alt="The original and the copy on top of each other, with a line between them" width="400">
  <img src="docs/subtitles.png" alt="Subtitles, each with the picture from the disc and a field with the text" width="300">
</p>

**Get it the way you like it**
- **On your phone.** Put it on the home screen, and it opens like an app. [How](docs/guide.md#on-your-phone)
- **Languages:** put audio and subtitles in the order you prefer, and leave out those you do not want.
- **Extra material:** deleted scenes, interviews and specials end up where Jellyfin shows them.
- **Timeline previews:** the small images in Jellyfin's timeline are made here, so your server does not have to.

**Set it up and forget it**
- **No screen or keyboard** needed after the installation. Settings, updates and shutdown are all on the page.
- **Works with your server:** over SFTP to another machine or a NAS, or to a folder on the same machine.
- **Safe to interrupt:** everything continues where it left off, and no file is replaced without asking.
- **Yours alone:** no cloud service. It runs on your own network and looks up titles on TMDB. Subtitles are read on the machine too.

## Install

> [!CAUTION]
> **JellyMaker is vibe-coded by me and my best AI friend, [Claude Code](https://claude.com/claude-code).** The AI writes the code, the documentation and the drawings, from my ideas and my testing at home. There are automated tests, but no independent developer has gone through the code.
>
> That is why it is fully open source, under the [MIT license](LICENSE). Read the code, change it, and build on it as you like.
>
> It installs programs as root, can format disks you choose, and moves and replaces files in your library when you ask it to. So use a spare PC, **keep a backup of what you cannot do without**, and try it with a few discs first. It comes without any warranty.

**You need** a spare 64-bit PC and a DVD drive. An old office PC is plenty. More drives are optional, and rip at the same time.

<p align="center"><img src="docs/setup.svg" alt="A small office PC with one or two USB DVD drives connected to it, more drives on a USB hub with its own power supply, and a phone that shows the page" width="720"></p>

**Easiest: the USB stick.** It installs everything on an empty PC and asks three questions. The [installation guide](docs/install.md) takes you through it, and you do not need to know Linux. The PC is erased.

**Already running [Debian 13](https://www.debian.org/download)?** Paste this line:

```bash
wget -qO- https://raw.githubusercontent.com/palletodap/jellymaker/HEAD/install.sh | sudo bash
```

It also installs [MakeMKV](https://www.makemkv.com), which reads the DVDs, and accepts its license for you. Use `sudo MAKEMKV=no bash` at the end to leave it out.

**Then** open the address it shows and **choose a password right away**, since the first visitor sets it. **Settings** takes you through the rest. You need two free keys: one from [TMDB](https://www.themoviedb.org/settings/api) for titles, and one from the [MakeMKV forum](https://forum.makemkv.com/forum/viewtopic.php?f=5&t=1053) for DVDs. With a key from your own Jellyfin, which is optional, it can also ask for a scan, and show which films a browser can play.

## Before you start

- **Keep it at home.** The page uses plain HTTP, so use it on your own network or through a VPN, never open to the internet.
- **Know your local rules.** Copying protected discs is restricted in many countries, even discs you own.

## More

- [Installation guide](docs/install.md): from an empty PC to your first DVD, and help with problems
- [User guide](docs/guide.md): every feature explained, and good things to know
- [Report a problem or suggest something](https://github.com/palletodap/jellymaker/issues)

<details>
<summary><b>For developers</b></summary>

Requires Node.js 20.15 or newer. Ripping needs MakeMKV, and the rest uses FFmpeg, MKVToolNix and Tesseract. Tests that need a program you do not have are skipped. The page opens on port 8080 and data is kept in `data/`.

```bash
npm ci
npm start
npm test
```

`image/build.sh` builds the USB image: the official Debian installer with the answers in `image/preseed.cfg` added.

</details>

## Ideas are welcome, and so is your own version

JellyMaker is made for my own needs: a shelf of DVDs, and a Jellyfin server to put them on. It is therefore made for DVDs and tested with them. I have no Blu-ray films to test with.

**Make it your own.** All of the code is here, and the [MIT license](LICENSE) lets you copy it, change it and share your own version. If you know better ways to do things than an AI does, improvements are very welcome too.

Suggestions are just as welcome. If you miss something, or something does not work with your discs, [open an issue](https://github.com/palletodap/jellymaker/issues) and tell about it.

## Credits

JellyMaker stands on the work of others:

- [MakeMKV](https://www.makemkv.com) reads the DVDs.
- [TMDB](https://www.themoviedb.org) provides titles, episodes and posters, and owns its logo. This product uses the TMDB API but is not endorsed or certified by TMDB.
- [PP-OCR](https://github.com/PaddlePaddle/PaddleOCR) and [Tesseract](https://github.com/tesseract-ocr/tesseract) read the subtitles.
- [FFmpeg](https://ffmpeg.org) converts the videos, makes the timeline images and lets you watch videos in the browser.
- [MKVToolNix](https://mkvtoolnix.download) sorts audio and subtitles.
- [Jellyfin](https://jellyfin.org) is what it is all for. JellyMaker is not affiliated with the Jellyfin project.

JellyMaker was called JellyUpload until January 2027, and the service and folders on the machine still are.

## License

[MIT](LICENSE). The programs above have their own licenses.

<sub>Film in the pictures of the player and the comparison: Big Buck Bunny, (c) Blender Foundation, [peach.blender.org](https://peach.blender.org), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).</sub>
