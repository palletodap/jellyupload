# User guide

What JellyMaker can do, one thing at a time. Not installed yet? Start with the [installation guide](install.md).

**Contents:** [Finding your way](#finding-your-way) · [Adding files](#adding-files) · [Ripping DVDs](#ripping-dvds) · [TV shows](#tv-shows) · [Extra material](#specials-and-extra-material) · [Audio and subtitles](#audio-and-subtitles) · [Several drives](#several-drives) · [Hands-free](#hands-free) · [A bigger disk](#a-bigger-disk) · [Sending](#sending) · [Names and folders](#names-and-folders) · [Make it play everywhere](#make-it-play-everywhere-beta) · [Subtitles as text](#subtitles-as-text) · [Timeline images](#timeline-images) · [On your phone](#on-your-phone) · [The machine](#the-machine)

## Finding your way

The bar on the left has four pages. On a phone it is at the bottom.

| Page | What it is for |
| --- | --- |
| **Home** | What needs you, what is being worked on, and what is done |
| **Discs and files** | Your drives, adding videos you already have, **Hands-free**, and how much room there is |
| **Library** | Choose films and episodes that should play everywhere, also in a browser |
| **Settings** | Rarely needed once it is set up. Each line shows what is chosen now |

![Home, with what needs you at the top, then what is being worked on, and what is done](home.png)

- **The number next to Home** is how many things there are for you to do. Everything else takes care of itself.
- **The ring** at the bottom of the bar shows how far everything has come since the machine last had nothing to do, and when it is done. The time is only shown when all of it is known. Press the ring to go to **Home**.

| The ring | Means |
| --- | --- |
| Purple, with a light going round | It is working |
| Yellow, with **!** | It waits for something, such as your server, and goes on by itself. It says what |
| Yellow, **Paused** | Press play to go on |
| Green | Everything is done. A number is how many things there are for you to do |

- **Pause the rest** at **Working on**, or the pause sign next to the ring, pauses everything that is converted, fetched and sent, both from discs and from your library. What has begun is finished first, and no more are started. A disc in the drive is still ripped to the end, and its titles wait here. Everything stays where it is, also when the machine is restarted, so this is the way to update with a long list. Press **Go on** afterwards.
- **Working on** shows each title step by step, such as **Rip**, **Make playable** and **Send**. Under each you see how fast it goes: MB/s when something is ripped, fetched or sent, and when it is converted, how many times faster than the film is played, and frames per second. Press the arrow for the details of what is being sent, and to cancel it.
- **Finished** shows the latest, with episodes of a season on one line. Press a line to see them one by one, compare, or look at the subtitles. **Clear list** only empties the list. Your files stay in your library.
- **Not now** hides something you do not need to do, such as checking a few subtitles. You still find it under **Finished**.

## The way from start to finish

Everything follows one of these paths. On **Home** you see which step each film is at, and the line **Next** tells what happens afterwards. Press it to change that, also while the film is being worked on.

```mermaid
flowchart TD
  A1[Insert a disc] --> A2[The disc is read, and the title is looked up] --> A3{Hands-free?}
  subgraph manual [By hand]
    M1[You check the title and episodes] --> M0{As on the disc, or My preferences?} --> M2[You press Rip and send, or Only rip] --> M3[Ripping]
  end
  subgraph auto [Hands-free]
    H1{Do you have it already?} -- Yes --> H2[The disc is skipped and comes out]
    H1 -- No --> H3[Ripping, and errors are tried again] --> H4[The disc comes out, ready for the next]
  end
  A3 -- No --> M1
  A3 -- Yes --> H1
  subgraph library [From your library]
    B1[You choose films, and press Make playable] --> B2[/Queue for fetching/] --> B3[Fetched from the library]
  end
  M3 --> T{File type}
  H4 --> T
  T -- Plays everywhere --> C1[/Queue for converting: discs go first/]
  B3 --> C1
  C1 --> C2[Subtitles are read, and the film is converted] --> D
  T -- As on the disc --> D{Who sends it?}
  D -- "You chose Send it" --> F
  D -- "You chose Wait for me" --> E1[You look at it on Home, and press Send] --> F
  D -- Hands-free --> S{"A movie, Send movies by itself is on, and everything fits?"}
  S -- Yes --> F[/Queue for sending: one file at a time/]
  S -- "No, and always for shows" --> E2[You check the title and episodes on Home, and press Send] --> F
  F --> G[In the library. A copy of a film that was there replaces it, unless you keep both]
  G --> K[/Waits for more of the same show/] --> L[Jellyfin is asked to scan] --> M[Ready to watch]
```

- **The title is checked once.** By hand you do it before the rip, and with hands-free after it, just before it is sent. A title that has been ripped is made playable meanwhile, so nothing waits for you but the sending.
- **Everything fits** means that the title is certain, the length is right, audio and subtitles follow your languages, there were no errors, and the movie is not on the server. See [Hands-free](#hands-free).
- **One film is fetched ahead**, so that the next one is ready when the machine is. Nothing is fetched when the library is on the same machine.
- **One or two are converted at a time**, depending on what is fastest on your machine. Each of two is slower than one alone, but together they get more done. The speed and the time left go by the latest minute and a half. **Done at** is for everything in the list: it counts fetching, converting and sending, and that one file is moved at a time. It is told when JellyMaker knows how fast your machine and network are, and gets better along the way.
- **Only one file is moved at a time.** Discs and films from the library take turns, both when they are fetched and when they are sent.

**When Jellyfin is asked to scan**, if it is set up under **Settings, Jellyfin**

```mermaid
flowchart TD
  A[A file has been sent] --> B{More of the same film or show on its way by itself?}
  B -- No --> H{Asked within the last 10 minutes, and other things on their way?}
  H -- No --> D[Jellyfin scans only the libraries with something new]
  H -- Yes --> I[Wait until the 10 minutes are over] --> D
  B -- Yes --> C[Wait for the rest, at most an hour] --> D
  D --> E{Did it turn up?}
  E -- Yes --> F[In Jellyfin is shown under Done]
  E -- Not within half an hour --> G[You are told on Home]
```

A film is not kept waiting for the next one, and a show is ready when its last episode on the way has been sent. Films that wait for you, or for a pause to end, do not hold the scan back. After an hour it only waits for files that are ready to be sent. **Ask now** under **Finished** does it at once.

| You can change | Until |
| --- | --- |
| **When it is ready:** send it, send it if all is well, or wait for you | It is being sent |
| **The original:** replace it, or keep it too | It is being sent |
| **Audio** and **Subtitles** of a film from your library: all languages, or only yours | It is being made playable |
| **File type** of a title from a disc | That title is being made playable, or sent |
| **Do it next:** which of those waiting comes first | It is its turn |

**Send if all is well** stops only those that need you. A film then waits on **Home** when more than 2 in 100 of its subtitles were hard to read, and more than 5 in all, or when some in your languages could not be made into text. Check the subtitles, and it is sent by itself. For discs, it is **Subtitles are hard to read** under **Settings, Workflow**, and works for titles that are made to play everywhere.

If you say **Wait for me** while a title from a disc is being made playable, it goes on, and then waits under what needs you. What has been sent, or is being sent, when you say so is not called back. **Home** shows how many have been sent, and how many wait for you.

**Your usual way** is under **Settings, Workflow**. It is what happens when you choose nothing else. From the start, films from your library are sent by themselves when you choose several at once, and a single one waits for you. The copy replaces the original, except for films that look like Blu-ray or 4K, where both are kept. When you press **Make playable**, you can change it for all of them, or press one of them to choose something else just for that. **Do it this way from now on** saves your choice.

## Adding files

1. Go to **Discs and files** and press **Add files**. Drag files or folders to the window, or choose them. You can also drag them straight to the page. Subtitle files can come along.
2. On **Home**, press **Check and send**. Title, season and episode are read from the file name and looked up on TMDB. If the title is wrong, press **Wrong title?** and search, or paste a link from IMDb or TMDB.
3. Press **Send**.

You can close the browser when the file has been received. If you closed it before that, add the same file again, and it continues.

![Discs and files, with two drives, hands-free and how much room there is](add.png)

## Ripping DVDs

Insert a disc. When it has been read, it appears on **Home**. Press **Check and rip**. Nothing is ripped until you say so.

![A disc with its episodes, ready to rip](disc.png)

- **Rip and send** sends each title as soon as it is ripped, while the rest of the disc goes on. **Only rip** lets you look at the titles first, and send them yourself. You can change your mind during the rip: press **Open**, and turn **Send when ripped** on or off.
- **How to save it:** choose **As on the disc** or **My preferences**. [What they mean](#audio-and-subtitles).
- **More choices** has the audio and subtitles to keep, and the file type, when you use My preferences. They follow your settings, so most of the time you do not need it.
- **Already on the server?** Movies and episodes you already have are marked before the rip. Episodes are recognized by season and episode number, whatever the files are called. Press **Skip them** to leave them out, or rip them anyway.
- **Edit while it rips.** Title, season and episode can be changed until the title is approved, which **Rip and send** does as soon as it is ripped.
- **Follow each title.** Press **Open** on **Home** to see every title on the disc, and whether it is being ripped, made playable or sent, or is in Jellyfin.
- **Speed and time left.** Each title shows the read speed, and the drive shows when the whole disc is done, so you know when to insert the next one. It takes into account that a drive is not equally fast all over the disc, and adjusts a little at a time to how fast it reads. It also learns how long the drive takes to get from one title to the next. JellyMaker remembers this for each drive, so the time gets better with every disc and is there from the start. Only the first disc in a new drive needs some seconds to be measured. Drives are slowest near the middle of the disc, which is the start and, on discs with two layers, also the end. Scratches slow them down too.
- **The wrong title?** Some discs hide the movie among many titles, or behind a code or a quiz in the menu. A code only guards the menu, so the movie can be ripped without it. JellyMaker chooses the longest title; if that is not the right one, turn off **Hands-free**, insert the disc again, press **Show disc menu**, tick the title there, and untick the wrong one. The length is shown next to it. Titles under 10 minutes are behind **Show short titles** in the list. Titles have the numbers of the disc, as in other players.
- **MakeMKV skipped a title?** Some discs are made so that a movie looks broken or empty. JellyMaker finds long titles that MakeMKV leaves out, puts them in the list, and reads them by itself, with all audio, subtitles and chapters and without loss of quality. They are never chosen for you, also not by **Hands-free**. If there are several, take the one the disc menu plays, since the others are often decoys with parts missing or in the wrong order, and watch a little of it before you send it. If the disc is copy protected, this needs [something extra](install.md#copy-protected-discs). **Disc details** shows what the disc and MakeMKV say about every title, with a button to copy it when you ask for help. It is also at the bottom of the disc menu.
- **Two movies on one disc?** Rip them one at a time, so that each gets its own title. Turn off **Hands-free**, tick the first one, press **Rip and send** when it has the right title. Then press **Read again** on the drive, or insert the disc again, and tick the other.
- **The first title takes a while to start**, because the disc has to be opened. The next ones normally follow right after. If there is a large title you did not choose in between, the disc is opened again instead.
- **Scratched discs.** You get a warning if the drive had trouble reading a title, so you can watch it before you send it.
- **Stop ripping** asks whether to keep what is already ripped.
- **A quiet drive.** The motor stops when the disc has been read, and starts again when you rip.

## TV shows

A disc does not say which episodes it holds. On the first disc of a season, JellyMaker starts with episode 1. On the others, enter the first episode and press **Number all**. There are three ways to check that it is right:

![Discs with a TV show are ripped one after the other, and wait on the page. One is opened when there is time: its own menu is shown, and every button is marked with the title it plays. The right episode is picked for each title, and all four are named, sent and turn up in the right place in Jellyfin. Meanwhile the drive keeps on ripping](shows.svg)

1. **Show disc menu** shows the menu of the disc, with every button marked with the title it plays. A short advert before the title is skipped. If the menu says *Episode 32* and the mark says *Title 3*, you know. Pick the episode right below. If it is the wrong show or season, change it at the top with **Wrong title?** and **Season**, and the episodes to choose from follow along. If the names fade in late, let the menu play for a moment. **Show titles** hides the marks if they cover something. The menu is kept until the titles have been sent or removed, so you can use it after the rip, when the disc is long out of the drive.
2. **The lengths fit the episodes** is shown when they all match TMDB. You get a warning at the title that is much shorter or longer than its episode.
3. **The play button** lets you watch a title when it has been ripped. Read what TMDB says about each episode, and press **It is this one** at the right one.

Many discs also hold one long title with all the episodes, or the same episodes again. Those are left unticked.

**Forgot a title?** You can add it while the disc is being ripped. Press **Rip this one too** at the title under **Show disc menu**, or at **Titles that were not chosen** in the window of the disc. It gets the episode after the title before it, so check that it is right. When the rip is over, insert the disc again and tick only the one you need. Turn off **Hands-free** first, or the disc may be skipped.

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

Under **Settings, Workflow** you put your languages in order. The first one that is on the disc becomes the default, and you choose whether other languages are kept or removed. **Turn on subtitles** decides if they are shown from the start: when the audio is in another language, always, or never.

**How a disc is saved.** Before each rip you choose between two ways:

- **As on the disc** saves everything in an MKV file and changes nothing: every language, in the same order, and not converted.
- **My preferences** does what you have chosen under **Settings, Workflow, My preferences**: the file type, your languages, and what happens with the others. **More choices** changes it for this disc only.

Tired of being asked? Press **Do it this way from now on**, or choose it at **How a disc is saved** under **Settings, Workflow**. Hands-free cannot ask, so it uses My preferences unless you have chosen As on the disc.

**A language has many names,** and JellyMaker knows them. Danish is found as `da`, `dan`, `da-DK`, *Danish*, *Dansk*, the Swedish *Danska* and the Finnish *Tanska*, and the same goes for the other languages. If a track has no language, or says English, its name is used: a track called *Danska* is Danish. A track nobody can tell the language of is kept.

Before each rip you can also untick what you do not want from that disc, such as a commentary. It is under **More choices**.

![Your languages and how discs are saved, under Settings](dvd-settings.png)

## Several drives

Connect two or three cheap USB drives, and each rips on its own while you change the disc in another.

- Each drive has its own box. Press **Eject** to see which is which.
- **Home** has a line for each disc, with the time left, how far each step is, and the speed. When one episode is ripped while another is made playable or sent, each has its own line.
- Connect one or two drives directly to the machine. For more, use a USB hub with its own power supply.
- Expect up to 9 GB of disk space for each disc until it has been sent.
- To use only one of them, pick it under **Settings, Workflow**.

If a disc fails in one drive, try it in the other. Drives differ in what they can read.

## Hands-free

For the days when you just want to feed the drives and look through it all later. Turn on **Hands-free** under **Discs and files**. A window explains it with pictures, and nothing starts before you press **Yes, start**.

![The window that explains hands-free](auto.png)

1. **Insert a disc.** It is read and ripped: the movie itself, or all the episodes. When it comes out, insert the next one.
2. **Errors are tried again.** If a title still cannot be read, or the drive gets stuck on it, the rest is ripped and the disc comes out. The drive's box turns red, so you can put the disc aside.
3. **Clean these discs** on **Home** lists every disc that had problems, and which episodes are missing. Clean the disc and insert it again, in any drive. Only what is missing is ripped, and it joins the others.
4. **Discs you already have are skipped**: movies that are on your server, and discs that have been ripped before. To rip one of them anyway, turn off hands-free first.
5. **In the evening** you check titles and episode numbers on **Home**, one line for each disc, and press **Send**.

**Send movies by itself** is a choice of its own in the same window. A movie is then sent only when the title is certain, the length fits TMDB, audio and subtitles follow your languages, there were no errors, and it is not on the server. Otherwise it waits for you and says why. Shows always wait for you, as a disc does not say which episodes it holds.

**Your languages** are shown in the window, because tracks you have chosen to remove cannot be brought back without ripping again. If you change them later, movies wait until you have accepted the new choice.

**Disk space:** **Discs and files** shows about how many DVDs there is room for. When it is full, the drives wait until something has been sent or deleted. If you want more room, [use a bigger disk](#a-bigger-disk).

## A bigger disk

Rips are kept on the JellyMaker machine until they have been sent. If its own disk is small, plug in another one, such as a USB SSD, even if it is only for a while.

1. Plug it in, and go to **Settings, Storage**.
2. Choose the disk. Model, format and USB or built-in are shown, so you can tell two of the same size apart. From then on, new rips and files go in a folder called `JellyMaker` on it. Nothing else on the disk is touched.
3. Press **Disconnect** before you unplug it.

- **The format** should be exFAT, NTFS (Windows) or ext4 (Linux). FAT32 does not work, as it cannot hold files over 4 GB.
- **Format** clears a disk and makes it exFAT. New disks and those with FAT32 need it; for others it is only if you want to start over. It **erases everything** on the disk. You see what is on it first, type `ERASE`, and press **Format as exFAT**. Press **Disconnect** first if the disk is in use, and send or remove the files that wait on it. The disk Debian runs from can never be chosen.
- **Show files** lists what JellyMaker keeps on a disk, and why: waiting for you, waiting to be sent, or a copy that is kept for a while. If something was left behind, for example by a rip that was interrupted, you can delete it there. An empty disk still shows a little used space, which it needs itself.
- **Files stay on the disk they are on.** You can change disk at any time. If you unplug one with files on it, they wait, and go on when it is back.
- **If the chosen disk is missing**, nothing is ripped until it is back or you choose another. It is found again by itself, also after a restart.

## Sending

**Home** shows how much is left and the speed. A network cable all the way gives up to about 110 MB/s, and an old 100 Mbit cable or switch about 11 MB/s.

**Space in your library** under **Discs and files** shows how full the disk is that your movies and shows end up on. If they are on the same disk, it is counted once; if they are on different disks, each has its own bar. It turns orange below 50 GB free and red below 10 GB. A few SFTP servers do not tell, and then it is not shown. **Home** tells you when there is less than 10 GB left.

- A file only appears in your library when it is complete. Until then it is in a `.jellymaker` folder next to your movies and shows.
- If the connection drops, it continues where it left off.
- If a file with the same name exists, you are asked before it is replaced.
- Jellyfin can be asked to scan afterwards. Set it up under **Settings, Jellyfin**. It happens when a film has been sent, or the last episode of a show that is on its way, and only the libraries that got something new are scanned. Other films on their way are not waited for, but there are at least 10 minutes between two scans until everything has been sent. More episodes of the same show are waited for, but not for more than an hour. **Test Jellyfin** tells which library in Jellyfin belongs to each of yours. When one cannot be found, all are scanned.
- If Jellyfin does not answer, it is asked again until it does, also after a restart. After the scan, JellyMaker looks whether each video has turned up, and shows **In Jellyfin** next to it. You can also see when Jellyfin was asked, and press **Ask now** if you do not want to wait for the rest. That can take a while in a big library. If a video has not turned up after half an hour, Jellyfin is asked once more, and after another half an hour you are told on **Home**. The file is in your library all the same. A scan of a large library can take hours, so JellyMaker goes on looking every hour for two weeks, and the message goes away by itself when the video turns up. **Look**, **Ask Jellyfin again** does it at once.
- Finished files are deleted from the JellyMaker machine right away. Under **Settings, Storage** you can keep them longer.

## Names and folders

```
movies/Home Alone 2 - Lost in New York (1992)/Home Alone 2 - Lost in New York (1992).mkv
shows/The Bear (2022) [tmdbid-136315]/Season 02/The Bear (2022) S02E03 - Sundae.mkv
```

- You can add as many movie and show libraries as you have. A title goes to the library that already has it, and you can always choose another.
- Folders you already have are reused, also when they are named a little differently.
- Under **Settings, Titles** you choose the language of the titles, whether folders carry an id, and whether episode files carry the title. Jellyfin goes by the season and episode number and finds the title itself.

## Make it play everywhere (beta)

Browsers cannot play the MPEG-2 video on a DVD, and not its subtitles either, which are small pictures. Jellyfin then has to convert the film every time somebody watches it in a browser, which is hard work for a small server. Under **Library** you can let the JellyMaker machine do it once instead. It makes a copy as an MP4 file, which plays everywhere.

> **Made for DVDs.** This is developed for films from DVDs, and tested with them. Files of the types MKV, MP4, M4V, AVI, MOV, TS, M2TS, MPG, MPEG, WMV and WEBM can be chosen, but films from Blu-ray and in 4K have not been tested. The subtitles on a Blu-ray are pictures of another kind (PGS), and do not come along. The colours of films in HDR may look pale. Keep the original of such films, and look at the copy before you use it.

1. Go to **Library**, and tick what you want. The list starts with what can be improved, and **All** shows the rest too. Press a show to see its seasons, and a season to see its episodes. The path at the top leads back. Only the box chooses: you can tick the whole show, a season, or single episodes, and only those that need it are taken.
2. Press **Make playable**. What is [usual for you](#the-way-from-start-to-finish) is chosen already. Change it for all of them, or for one at a time, and press **Start**.

   **Audio** and **Subtitles** decide which languages come along. **My languages** are those under **Settings, Workflow**: they are shown when you choose it, or hold the mouse over it. The language the film was made in is always kept as audio. It is looked up on TMDB, and if it is not found there, all audio is kept.

   ![The window where you choose what happens with each film](flow.png)

3. The rest happens by itself, and you can follow it on **Home**. It often takes in between a quarter and all of the length of the film for each.

![The library, with what can be improved](library.png)

| The list says | It means |
| --- | --- |
| **Plays directly** | A browser can play the file as it is, or there is a copy that it can play |
| **Quick fix** | The picture is fine. Only the sound or the kind of file is changed, so it is fast, and the picture is copied without any change |
| **Needs converting** | The picture has to be made again. This is so for all DVDs |

- **Jellyfin tells what is inside the files** when its address and key are entered under **Settings, Jellyfin**. What makes a file need it is shown below its name, such as *MPEG-2 video*. Browsers are different, so the list goes by what Chrome, Edge and Safari can all do. It is a good guess, and not a promise for every device.
- **Without Jellyfin**, the list goes by the type of the file: MP4 and WEBM play directly, others need converting. This also happens when Jellyfin does not answer, or when its folders cannot be matched with yours. A line above the list tells you why.
- **New films** show up when Jellyfin has scanned the library.
- **Blu-ray and 4K** can be chosen, but you are warned before it starts.
- **The list is kept for a while**, as it takes some seconds to look through a big library over the network. Press the round arrow above the list if you have changed something outside JellyMaker.
- **Several things at once.** While one is converted, the next is fetched from the server and the one before it is sent, so the machine does not wait for the network. Only one file is moved at a time. Two are converted at once when the machine has at least 6 processor threads and 8 GB of memory, and only if it helps: the first time, JellyMaker holds each of them back for a minute in turn, and measures what they do alone and together. If two do not get at least 10% more done, it converts one at a time from then on. Open the line with those that are waiting on **Home** to see what it found.
- **You can close the page**, add more, and rip discs meanwhile, but everything goes a little slower.

When the copies are not put in place by themselves, they wait on **Home**. Press **Look**, **See the copy** and **Watch it here**. This plays the copy itself, just as a browser gets it from Jellyfin. Then put it in the library, or delete the copy.

The copy is an MP4 file with H.264 video and AAC audio. When you start, you choose what happens with the original:

- **Replace it.** This is what is usual. The copy gets the name of the original, so there is only one in Jellyfin. The original is not deleted, but moved to the folder `.jellymaker/originals` in the library, which Jellyfin does not look in. It still takes up space there, until you delete it under **Library**.
- **Keep it too.** The copy is called *Name - Browser.mp4*, and is put next to the original. For movies, Jellyfin shows it under **Version**. An episode may be shown twice.

If you kept both, you can press **Details** and **Replace the original** later, as long as it is under **Finished**.

**See the difference.** Press **See the copy** and then **Compare**. The original and the copy lie on top of each other, and you drag a line between them. They are always at the same frame. You can also see them side by side, stop the picture, zoom in, fill the whole screen, and choose between four places in the film. The clips are made together with the copy, take up to about 40 MB, and are kept until you press **Clear list**. Titles from a disc have them too, under **Compare with the disc**.

<img src="compare.png" width="700" alt="The original and the copy on top of each other, with a line between them">

**Originals that were replaced** are listed under **Library**. Press **See them** to put one back, which deletes the copy, or to delete them all for good when you are happy with the copies. An original is not deleted if its copy is not there any more. A small note about each original is kept next to them in the library. So the list is the same in every JellyMaker that uses the same library folder, and it is back if you install JellyMaker again.

- Jellyfin has to scan the library before it shows the change. JellyMaker asks it to, when it is set up under **Settings, Jellyfin**.
- Jellyfin remembers what you have watched when it knows the TMDB or TVDB number of the title. Without a number, the copy is shown as not watched.
- Do not use **Delete** in Jellyfin to remove an original that has a copy next to it. For a movie it deletes the whole folder, with the copy in it.

Good to know:

- **Quality.** The video is converted at a high quality, so it is hard to see a difference, but it is not identical. A film takes about the same space as on the DVD. A few places are tried first, and a film with a lot of grain is compressed a little more, since it would become much larger otherwise. What browsers can play already is copied without any change.
- **Subtitles become text**, which you can check and correct. See [Subtitles as text](#subtitles-as-text).
- **Space.** The machine needs room for a film twice while it works, for the next one it has fetched, and for the copies that wait for you. When space is short, it does less at a time.
- **Pause.** What is being worked on is finished first. The rest wait until you press play.
- **When something goes wrong.** One that fails does not stop the others, and is shown on **Home**, where you can try again. If the server is away or the disk is full, the list waits and goes on by itself. After a restart it starts over with what it was making, and keeps the rest.
- **Films that have a copy already** cannot be chosen.

### Subtitles as text

The subtitles on a DVD are small pictures. They are read on your own machine, and saved as text next to the film. You get the languages you have chosen under **Settings, Workflow**, or all of them when none of those are on the disc. For films from your library you can also choose **All**.

**Languages it can read:** Danish, Dutch, English, Finnish, French, German, Icelandic, Italian, Norwegian, Spanish and Swedish. Subtitles in other languages do not come along in the copy, and you are told. They are still in the original.

**The same subtitles twice.** Many discs have the same text twice, for two shapes of the picture. Only the one that was easiest to read is kept, so Jellyfin shows *Danish* and not also a second one, and **Details** tells that one was left out. Subtitles that are not the same are all kept, such as those for the hard of hearing, for a commentary, or only for signs. This is done when a film is made playable, not for titles that are sent as they are on the disc. For films you have already, see below.

**Simplify subtitles.** Press **Look for them** at the bottom of **Library** to find the same subtitles twice next to the films that are there already. You see what is removed and what stays, and nothing happens before you press **Remove**. It looks at the `.srt` files. Those inside an MKV file are simplified when you make the film playable.

Every picture is read two or more times in different ways, slanted letters are made upright first, and each letter is compared with all the others in the film. Mistakes are rare, but possible.

**Check those it was not sure about.** You are told how many there are, often none. Press **Check** on **Home**, or **Check subtitles** at the title, to see each of them next to the picture from the disc, correct the text, and press **Save**. Empty the field to leave a subtitle out. When the disc has the same language twice, you are only asked once about what is the same in both. You can also do it after the copy was put in your library, until you press **Clear list**.

<img src="subtitles.png" width="600" alt="The subtitles, each with the picture from the disc and a field with the text">

**Look through all of them.** Press **Subtitles**, or the language in **Check subtitles**, such as **All English**. **Find a word** shows only those with that word.

**Ask for help.** **Save as picture** puts those that were hard to read, and those you have corrected, in one picture. **Save all as pictures** does the same with every subtitle in the language you are looking at, on a few pictures. Your browser may ask if several files can be downloaded.

**Read them again.** When an update makes JellyMaker better at reading, **Read all again** appears under **Library**, and **Read subtitles again** next to each copy under **Finished** on **Home**. Try one first if you like. You can also do it at any time under **Details**.

- The subtitles are taken from the original, which must still be there. It takes a few minutes for an episode, and the video is not converted again.
- Only the small files with text are replaced in your library. What you have corrected is kept.
- Those that wait are read in order. **Read it next** moves one to the front. Open the line with those that are waiting to see it.

Good to know:

- **Text at the top.** Jellyfin shows `.srt` files at the bottom only. When a disc also has text at the top, you get the same subtitles once more, called **Placed**, which are shown where they were on the disc. Use the ordinary ones on a TV or an app that cannot play the film with *Placed* directly.
- **Files with text.** The subtitles are saved as `.srt` files, and `.ass` for *Placed*, which you can also correct later in any text editor.

### From a disc, before it is sent

You can get new DVDs this way from the start. Choose **My preferences** before you rip, with **Plays everywhere (MP4)** at **File type** under **Settings, Workflow**, or under **More choices** for one disc. Each title is then converted after it was ripped, and sent as *Name.mp4* with its subtitles **instead of** the MKV file, so there is only one in your library.

- You can rip the next disc meanwhile. Titles from discs go before those from your library.
- All audio and subtitles that you keep in the rip come along.
- Press **Check subtitles** on the title before you send it, or under **Finished** afterwards, until you press **Clear list**.
- If a title cannot be converted, it is sent as it is on the disc, and you are told why.
- With **As on the disc (MKV)**, nothing is lost. You can always make it play everywhere later under **Library**.

## Timeline images

JellyMaker makes the small preview images for Jellyfin's timeline (trickplay). To use them, turn on these three for each library in Jellyfin:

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

- **Updates:** press **Update now** under **Settings, System**. It also updates Debian, and keeps your settings and queue. It cannot be done while a drive is ripping, or while a film is being made playable. If more are waiting, press **Pause the rest** on **Home**, wait until it says that you can update, and press **Go on** afterwards.
- **Saving power:** press **Shut down**, or let the machine turn itself off when it has not been used for a while. It never does that during a rip, while something is being sent or made playable, or while someone is logged in over SSH, and the page warns five minutes before. Titles waiting for you are kept. Use the power button to turn it on again.
- **Log out** is at the bottom of **Settings**.
- **Passwords and keys** are stored unencrypted in `/var/lib/jellymaker/settings.json`, readable only by the service and root.
- **Log:** `sudo journalctl -u jellymaker`. It also has the average speed of each rip.
- **Forgotten password:** stop the service with `sudo systemctl stop jellymaker`, change `"auth"` to `null` in `settings.json`, start it with `sudo systemctl start jellymaker`, and choose a new one.

Something not working? See [Problems](install.md#problems).
