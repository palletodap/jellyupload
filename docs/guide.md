# User guide

What JellyUpload can do, one thing at a time. Not installed yet? Start with the [installation guide](install.md).

**Contents:** [Adding files](#adding-files) · [Ripping DVDs](#ripping-dvds) · [TV shows](#tv-shows) · [Extra material](#specials-and-extra-material) · [Audio and subtitles](#audio-and-subtitles) · [Several drives](#several-drives) · [Full auto](#full-auto) · [A bigger disk](#a-bigger-disk) · [Uploads](#uploads) · [Names and folders](#names-and-folders) · [Convert to MP4](#convert-to-mp4-beta) · [Subtitles as text](#subtitles-as-text) · [Timeline images](#timeline-images) · [On your phone](#on-your-phone) · [The machine](#the-machine)

## Adding files

1. Drag files or folders to the page, or press **Choose files**. Subtitle files can come along.
2. Check the title, season and episode. They are read from the file name and looked up on TMDB. If the title is wrong, press **Change title** and search, or paste a link from IMDb or TMDB.
3. Press **Upload**.

You can close the browser when the file has been received. If you closed it before that, add the same file again, and it continues.

![The upload page with a DVD and a file ready for review](upload.png)

## Ripping DVDs

Insert a disc. When it has been read, it appears under **Ready for review**. Nothing is ripped until you press **Rip**.

- **Upload when ripped** sends each title as soon as it is ripped, while the rest of the disc goes on. You can turn it on or off during the rip.
- **Already on the server?** Movies and episodes you already have are marked before the rip. Episodes are recognized by season and episode number, whatever the files are called. Press **Skip them** to leave them out, or rip them anyway.
- **Edit while it rips.** Title, season and episode can be changed until the upload starts.
- **Speed and time left.** Each title shows the read speed, and the drive shows when the whole disc is done, so you know when to insert the next one. It takes into account that a drive is not equally fast all over the disc, and adjusts a little at a time to how fast it reads. It also learns how long the drive takes to get from one title to the next. JellyUpload remembers this for each drive, so the time gets better with every disc and is there from the start. Only the first disc in a new drive needs some seconds to be measured. Drives are slowest near the middle of the disc, which is the start and, on discs with two layers, also the end. Scratches slow them down too.
- **The wrong title?** Some discs hide the movie among many titles, or behind a code or a quiz in the menu. A code only guards the menu, so the movie can be ripped without it. JellyUpload chooses the longest title; if that is not the right one, turn off **Full auto**, insert the disc again, press **Show disc menu**, tick the title there, and untick the wrong one. The length is shown next to it. Titles under 10 minutes are behind **Show short titles** in the list. Titles have the numbers of the disc, as in other players.
- **MakeMKV skipped a title?** Some discs are made so that a movie looks broken or empty. JellyUpload finds long titles that MakeMKV leaves out, puts them in the list, and reads them by itself, with all audio, subtitles and chapters and without loss of quality. They are never chosen for you, also not by **Full auto**. If there are several, take the one the disc menu plays, since the others are often decoys with parts missing or in the wrong order, and watch a little of it before the upload. If the disc is copy protected, this needs [something extra](install.md#copy-protected-discs). **Disc details** shows what the disc and MakeMKV say about every title, with a button to copy it when you ask for help. It is also at the bottom of the disc menu.
- **Two movies on one disc?** Rip them one at a time, so that each gets its own title. Turn off **Full auto**, tick the first one, press **Rip**, and give it its title. Then press **Read again** on the drive, or insert the disc again, and tick the other.
- **The first title takes a while to start**, because the disc has to be opened. The next ones normally follow right after. If there is a large title you did not choose in between, the disc is opened again instead.
- **Scratched discs.** You get a warning if the drive had trouble reading a title, so you can watch it before the upload.
- **Stop ripping** asks whether to keep what is already ripped.
- **A quiet drive.** The motor stops when the disc has been read, and starts again when you rip.

## TV shows

A disc does not say which episodes it holds. On the first disc of a season, JellyUpload starts with episode 1. On the others, enter the first episode and press **Number all**. There are three ways to check that it is right:

1. **Show disc menu** shows the menu of the disc, with every button marked with the title it plays. A short advert before the title is skipped. If the menu says *Episode 32* and the mark says *Title 3*, you know. Pick the episode right below. If the names fade in late, let the menu play for a moment. **Show titles** hides the marks if they cover something.
2. **The warning about length** appears when the title is much shorter or longer than the episode on TMDB.
3. **The play button** lets you watch a title when it has been ripped. Read what TMDB says about each episode, and press **It is this one** at the right one.

Many discs also hold one long title with all the episodes, or the same episodes again. Those are left unticked.

On some discs the picture of the menu is copy protected, and only the buttons can be shown, unless you [add support for it](install.md#copy-protected-discs).

## Specials and extra material

Tick the title and choose its **Type**:

| Type | Use it for |
| --- | --- |
| *Special* | Specials that TMDB knows. Jellyfin keeps them as season 0 |
| *Extra*, *Behind the scenes*, *Deleted scene*, *Interview*, *Featurette*, *Trailer* | Everything else. Type a name, and Jellyfin shows it on the page of the movie or show |

Nothing extra is ticked for you. Titles under 10 minutes are behind **Show short titles**.

**A bonus disc** is often suggested as the movie itself. Change the type of every title you choose.

## Audio and subtitles

Under **Settings, DVD** you put your languages in order. The first one that is on the disc becomes the default, and you choose whether other languages are kept or removed. **Turn on subtitles** decides if they are shown from the start: when the audio is in another language, always, or never.

Before each rip you can also untick what you do not want from that disc, such as a commentary.

![Drives and languages under Settings](dvd-settings.png)

## Several drives

Connect two or three cheap USB drives, and each rips on its own while you change the disc in another.

- Each drive has its own box. Press **Eject** to see which is which.
- Fold a disc to see just the time left, a bar and percentage for the whole disc, how much is uploaded, and whether it needs you. With more than one disc, it folds by itself when you press **Rip**.
- Connect the drives directly to the machine, or through a hub with its own power supply.
- Expect up to 9 GB of disk space for each disc until it has been uploaded.
- To use only one of them, pick it under **Settings, DVD**.

If a disc fails in one drive, try it in the other. Drives differ in what they can read.

## Full auto

For the days when you just want to feed the drives and look through it all later. Turn on **Full auto** on the front page. A window explains it with pictures, and nothing starts before you press **Yes, start**.

![The window that explains full auto](auto.png)

1. **Insert a disc.** It is read and ripped: the movie itself, or all the episodes. When it comes out, insert the next one.
2. **Errors are tried again.** If a title still cannot be read, or the drive gets stuck on it, the rest is ripped and the disc comes out. The drive's box turns red, so you can put the disc aside.
3. **Try these discs again** lists every disc that had problems, and which episodes are missing. Clean the disc and insert it again, in any drive. Only what is missing is ripped, and it joins the others.
4. **Discs you already have are skipped**: movies that are on your server, and discs that have been ripped before. To rip one of them anyway, turn off full auto first.
5. **In the evening** you check titles and episode numbers under **Ready for review**, and press **Upload**.

**Upload movies by itself** is a choice of its own in the same window. A movie is then uploaded only when the title is certain, the length fits TMDB, audio and subtitles follow your languages, there were no errors, and it is not on the server. Otherwise it waits for you and says why. Shows always wait for you, as a disc does not say which episodes it holds.

**Your languages** are shown in the window, because tracks you have chosen to remove cannot be brought back without ripping again. If you change them later, movies wait until you have accepted the new choice.

**Disk space:** the front page shows about how many DVDs there is room for. When it is full, the drives wait until something has been uploaded or deleted. If you want more room, [use a bigger disk](#a-bigger-disk).

## A bigger disk

Rips are kept on the JellyUpload machine until they are uploaded. If its own disk is small, plug in another one, such as a USB SSD, even if it is only for a while.

1. Plug it in, and go to **Settings, Storage**.
2. Choose the disk. Model, format and USB or built-in are shown, so you can tell two of the same size apart. From then on, new rips and files go in a folder called `JellyUpload` on it. Nothing else on the disk is touched.
3. Press **Disconnect** before you unplug it.

- **The format** should be exFAT, NTFS (Windows) or ext4 (Linux). FAT32 does not work, as it cannot hold files over 4 GB.
- **Format** clears a disk and makes it exFAT. New disks and those with FAT32 need it; for others it is only if you want to start over. It **erases everything** on the disk. You see what is on it first, type `ERASE`, and press **Format as exFAT**. Press **Disconnect** first if the disk is in use, and upload or remove the files that wait on it. The disk Debian runs from can never be chosen.
- **Show files** lists what JellyUpload keeps on a disk, and why: waiting for you, waiting to be uploaded, or a copy that is kept for a while. If something was left behind, for example by a rip that was interrupted, you can delete it there. An empty disk still shows a little used space, which it needs itself.
- **Files stay on the disk they are on.** You can change disk at any time. If you unplug one with files on it, they wait, and go on when it is back.
- **If the chosen disk is missing**, nothing is ripped until it is back or you choose another. It is found again by itself, also after a restart.

## Uploads

**Transfers** shows the speed and the time left. A network cable all the way gives up to about 110 MB/s, and an old 100 Mbit cable or switch about 11 MB/s. Only the four latest finished uploads are shown; press **Show all** to see the rest.

**Space in your library** shows how full the disk is that your movies and shows end up on. If they are on the same disk, it is counted once; if they are on different disks, each has its own bar. It turns orange below 50 GB free and red below 10 GB. A few SFTP servers do not tell, and then it is not shown.

- A file only appears in your library when it is complete. Until then it is in a `.jellyupload` folder next to your movies and shows.
- If the connection drops, the upload continues where it left off.
- If a file with the same name exists, you are asked before it is replaced.
- Jellyfin can be asked to scan afterwards. Set it up under **Settings, Jellyfin**. It happens when all uploads are done, and only the libraries that got something new are scanned. If a disc is still being ripped with **Upload when ripped**, or more copies are on their way, JellyUpload waits for them, but not for more than an hour. **Test Jellyfin** tells which library in Jellyfin belongs to each of yours. When one cannot be found, all are scanned.
- If Jellyfin does not answer, it is asked again until it does, also after a restart. After the scan, JellyUpload looks whether each video has turned up, and shows **In Jellyfin** next to it. You can also see when Jellyfin was asked, and press **Ask now** if you do not want to wait for the rest. That can take a while in a big library. If a video has not turned up after half an hour, you are told.
- Finished files are deleted from the JellyUpload machine right away. Under **Settings, Storage** you can keep them longer.

## Names and folders

```
movies/Home Alone 2 - Lost in New York (1992)/Home Alone 2 - Lost in New York (1992).mkv
shows/The Bear (2022) [tmdbid-136315]/Season 02/The Bear (2022) S02E03 - Sundae.mkv
```

- You can add as many movie and show libraries as you have. A title goes to the library that already has it, and you can always choose another.
- Folders you already have are reused, also when they are named a little differently.
- Under **Settings, Titles** you choose the language of the titles, whether folders carry an id, and whether episode files carry the title. Jellyfin goes by the season and episode number and finds the title itself.

## Convert to MP4 (beta)

Browsers cannot play the MPEG-2 video on a DVD, and not its subtitles either, which are small pictures. Jellyfin then has to convert the film every time somebody watches it in a browser, which is hard work for a small server. Under **Convert** you can let the JellyUpload machine do it once instead.

> **Made for DVDs.** This is developed for films from DVDs, and tested with them. Files of the types MKV, MP4, M4V, AVI, MOV, TS, M2TS, MPG, MPEG, WMV and WEBM can be chosen, but films from Blu-ray and in 4K have not been tested. The subtitles on a Blu-ray are pictures of another kind (PGS), and do not come along. The colours of films in HDR may look pale. Keep the original of such films, and look at the copy before you use it.

1. Find films and episodes in your library, and tick them. You can tick whole folders, such as a season, and go on ticking in other folders. The way to the open folder is shown at the top. Press a name there to go back to it. Press **Make copies**.
2. Choose what happens to the original, and whether each copy is put in the library by itself when it is ready. Press **Start**.
3. The copies are made by themselves, often in between a quarter and all of the length of the film for each. While one is converted, the next is fetched from the server and the one before it is sent, so the machine does not wait for the network. Only one file is moved at a time. Two are converted at once when the machine has at least 6 processor threads and 8 GB of memory, and only if it helps: the first time, JellyUpload holds each of them back for a minute in turn, and measures what they do alone and together. If two do not get at least 10% more done, it converts one at a time from then on. The list tells what it found. You can close the page, add more to the list, and rip discs meanwhile, but everything goes a little slower.

<img src="reformat.png" width="700" alt="The list of copies: two are being converted, one is ready, and the next has been fetched">

When the copies are not put in place by themselves, press **See the copy** and **Watch it here**. This plays the copy itself, just as a browser gets it from Jellyfin. Then put it in the library, or delete the copy.

The copy is an MP4 file with H.264 video and AAC audio. When you start, you choose what happens with the original:

- **Stays, so there are two files.** The copy is called *Name - Browser.mp4*. For movies, Jellyfin shows it under **Version**. An episode may be shown twice.
- **Is replaced by the copy.** The copy gets the name of the original, so there is only one in Jellyfin. The original is not deleted, but moved to the folder `.jellyupload/originals` in the library, which Jellyfin does not look in. It still takes up space there.

If you kept both, you can press **Details** and **Replace the original** later, as long as the copy is in the list.

**See the difference.** Press **See the copy** and then **Compare**. The original and the copy lie on top of each other, and you drag a line between them. They are always at the same frame. You can also see them side by side, stop the picture, zoom in, fill the whole screen, and choose between four places in the film. The clips are made together with the copy, take up to about 40 MB, and are kept until you press **Clear finished**. Titles from a disc have them too, under **Compare with the disc**.

<img src="compare.png" width="700" alt="The original and the copy on top of each other, with a line between them">

**Originals that were replaced** are listed under **Convert**. Press **See them** to put one back, which deletes the copy, or to delete them all for good when you are happy with the copies. An original is not deleted if its copy is not there any more.

- Jellyfin has to scan the library before it shows the change. JellyUpload asks it to, when it is set up under **Settings, Jellyfin**.
- Jellyfin remembers what you have watched when it knows the TMDB or TVDB number of the title. Without a number, the copy is shown as not watched.
- Do not use **Delete** in Jellyfin to remove an original that has a copy next to it. For a movie it deletes the whole folder, with the copy in it.

Good to know:

- **Quality.** The video is converted at a high quality, so it is hard to see a difference, but it is not identical. A film takes about the same space as on the DVD. A few places are tried first, and a film with a lot of grain is compressed a little more, since it would become much larger otherwise. What browsers can play already is copied without any change.
- **Subtitles become text**, which you can check and correct. See [Subtitles as text](#subtitles-as-text).
- **Space.** The machine needs room for a film twice while it works, for the next one it has fetched, and for the copies that wait for you. When space is short, it does less at a time.
- **Pause.** What is being worked on is finished first. The rest wait until you press **Go on**.
- **When something goes wrong.** One that fails does not stop the others. If the server is away or the disk is full, the list waits and goes on by itself. After a restart it starts over with what it was making, and keeps the rest.
- **Films that have a copy already** cannot be chosen, and are left out when you tick a folder.

### Subtitles as text

The subtitles on a DVD are small pictures. They are read on your own machine, and saved as text next to the film. You get the languages you have chosen under **Settings, DVD**, or all of them when none of those are on the disc.

**Languages it can read:** Danish, Dutch, English, Finnish, French, German, Icelandic, Italian, Norwegian, Spanish and Swedish. Subtitles in other languages do not come along in the copy, and you are told. They are still in the original.

Every picture is read two or more times in different ways, slanted letters are made upright first, and each letter is compared with all the others in the film. Mistakes are rare, but possible.

**Check those it was not sure about.** You are told how many there are, often none. Press **Check subtitles** to see each of them next to the picture from the disc, correct the text, and press **Save**. Empty the field to leave a subtitle out. When the disc has the same language twice, you are only asked once about what is the same in both. You can also do it after the copy was put in your library, until you press **Clear finished**.

<img src="subtitles.png" width="600" alt="The subtitles, each with the picture from the disc and a field with the text">

**Look through all of them.** Press **Subtitles**, or the language in **Check subtitles**, such as **All English**. **Find a word** shows only those with that word.

**Ask for help.** **Save as picture** puts those that were hard to read, and those you have corrected, in one picture. **Save all as pictures** does the same with every subtitle in the language you are looking at, on a few pictures. Your browser may ask if several files can be downloaded.

**Read them again.** When an update makes JellyUpload better at reading, **Read subtitles again** appears next to the copies that were made before, and **Read all again** under the list. Try one first if you like. You can also do it at any time under **Details**.

- The subtitles are taken from the original, which must still be there. It takes a few minutes for an episode, and the video is not converted again.
- Only the small files with text are replaced in your library. What you have corrected is kept.
- Those that wait are read in order. **Read it next** moves one to the front.

Good to know:

- **Text at the top.** Jellyfin shows `.srt` files at the bottom only. When a disc also has text at the top, you get the same subtitles once more, called **Placed**, which are shown where they were on the disc. Use the ordinary ones on a TV or an app that cannot play the film with *Placed* directly.
- **Files with text.** The subtitles are saved as `.srt` files, and `.ass` for *Placed*, which you can also correct later in any text editor.

### From a disc, before the upload

You can get new DVDs in this format from the start. Choose it at **Format** on the disc before you rip, or for all discs under **Settings, DVD**. Each title is then converted after it was ripped, and uploaded as *Name.mp4* with its subtitles **instead of** the MKV file, so there is only one in your library.

- You can rip the next disc meanwhile. Titles from discs go before the list under **Convert**.
- All audio and subtitles that you keep in the rip come along.
- Press **Check subtitles** on the title before you upload it, or under **Transfers** afterwards, until you press **Clear finished**.
- If a title cannot be converted, it is uploaded as it is on the disc, and you are told why.
- With **As on the disc**, nothing is lost. You can always make a copy later under **Convert**.

## Timeline images

JellyUpload makes the small preview images for Jellyfin's timeline (trickplay). To use them, turn on these three for each library in Jellyfin:

- Trickplay
- *Save trickplay images next to media*
- *Extract trickplay images during the library scan*. Without it, Jellyfin first finds them during its nightly trickplay task

Keep the width at 320 and the tiles at 10 x 10, which are the defaults. **Show timeline images** lets you see them here. On the server they are in a folder ending in `.trickplay` next to the video. You can turn them off under **Settings, Jellyfin**.

## On your phone

The page fits a phone, and you can put it on the home screen, where it opens like an app.

- **iPhone and iPad:** open the page in Safari, press the share button, and choose **Add to Home Screen**. Use the number address, for example `http://192.168.1.50`. Log in once more the first time, as the app does not share the login with Safari.
- **Android:** open the page in Chrome, press the menu, and choose **Add to Home screen**. It gets the icon, but opens in the browser, as Android asks for a secure address to do more.

The phone must be on the same network as the machine.

## The machine

- **Updates:** press **Update now** under **Settings, System**. It also updates Debian, and keeps your settings and queue. It cannot be done while a drive is ripping, or while something is being worked on under **Convert**. If more are waiting there, press **Pause**, wait until what is being worked on is done, update, and press **Go on**.
- **Saving power:** press **Shut down**, or let the machine turn itself off when it has not been used for a while. It never does that during a rip or an upload, or while someone is logged in over SSH, and the page warns five minutes before. Titles waiting for you are kept. Use the power button to turn it on again.
- **Passwords and keys** are stored unencrypted in `/var/lib/jellyupload/settings.json`, readable only by the service and root.
- **Log:** `sudo journalctl -u jellyupload`. It also has the average speed of each rip.
- **Forgotten password:** stop the service with `sudo systemctl stop jellyupload`, change `"auth"` to `null` in `settings.json`, start it with `sudo systemctl start jellyupload`, and choose a new one.

Something not working? See [Problems](install.md#problems).
