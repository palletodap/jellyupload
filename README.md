# JellyUpload

Webside til at lægge film og serier i Jellyfin-mapper uden FileZilla. Den kører på en maskine, der altid er tændt, fx en ThinkCentre.

1. Træk filer eller mapper ind i browseren. De gemmes først på JellyUpload-maskinen.
2. Titel, sæson og afsnit læses af filnavnet og slås op på TMDB. Er den i tvivl, søger du selv på titel, IMDb-link eller TMDB-link, eller skriver titlen.
3. Tjek den endelige sti, og godkend.
4. Filen sendes over SFTP (eller til en lokal mappe) i baggrunden. Browseren kan lukkes, når filen er modtaget.
5. Når alt er sendt, bedes Jellyfin scanne biblioteket.

```
film/Alene hjemme 2 - Glemt i New York (1992)/Alene hjemme 2 - Glemt i New York (1992).mkv
serier/The Bear (2022) [tmdbid-136315]/Season 02/The Bear (2022) S02E03 - Sundae.mkv
```

Titlerne er danske som standard. Under Indstillinger kan du vælge engelsk eller vælge, om TMDB- eller IMDb-nummeret skal med i mappenavnet (standard: kun for serier). Findes mappen allerede på serveren, bruges den.

## Installation på Debian eller Ubuntu

Installér Docker og hent dette repo. Kør så i mappen:

```bash
docker compose up -d --build
```

Åbn `http://<maskinens-ip>`, og vælg adgangskoden med det samme: den første, der åbner siden, bestemmer den. Resten sættes op under **Indstillinger**.

Uden Docker (Node.js 22 eller nyere), på port 8080:

```bash
npm ci --omit=dev && npm start
```

## Rip af dvd

Sæt drevet til, og find dets sg-enhed (fx `sg1`):

```bash
ls /sys/block/sr0/device/scsi_generic
```

Skriv den i en fil ved navn `.env` i mappen (`DVD_SG=/dev/sg1`), og start med dvd-delen slået til:

```bash
docker compose -f compose.yml -f compose.dvd.yml up -d --build
```

Første gang bygges MakeMKV med, og du accepterer dermed [MakeMKV's licens](https://www.makemkv.com). Læg nøglen ind under **Indstillinger**, og tryk **Test drev**. Tages usb-drevet ud og sættes i igen, skal kommandoen køres igen; tjek også, om `sg`-nummeret er ændret.

1. Sæt en disc i. Den læses, titlen slås op, og de sandsynlige titler på discen vælges.
2. Tryk **Rip og upload**, eller rip først og tjek bagefter. Titel, ID, sæson og afsnit kan ændres, mens der rippes.
3. Discen skubbes ud, når den er færdig.

**Serier:** Discen fortæller ikke, hvilke afsnit den indeholder. Skriv det første afsnit, og nummerér i rækkefølge. Brug **Se klip** på en færdig rip til at tjekke. Passer længden ikke med TMDB, får du en advarsel.

**Lyd og undertekster:** Under Indstillinger vælger du en prioriteret liste for hver, fx dansk og så engelsk. Det første sprog, der findes på discen, bliver standard. Andre sprog kan beholdes eller fjernes; originalsproget og spor uden sprogangivelse beholdes altid.

Uden Docker skal `makemkvcon`, `mkvtoolnix`, `ffmpeg` og `eject` være installeret, og brugeren skal være med i gruppen `cdrom`.

Kopibeskyttede discs må som udgangspunkt ikke omgås i Danmark, heller ikke dem, du selv ejer.

## Godt at vide

- `data/settings.json` indeholder SFTP-adgangskode og API-nøgler i klartekst, kun læsbar for ejeren. Del den ikke.
- Siden bruger almindelig HTTP. Brug den på hjemmenetværket eller gennem VPN/Tailscale, ikke åbent på internettet.
- Afbrudte uploads genoptages. Lukkede du browseren undervejs, så træk den samme fil eller mappe ind igen.
- Ufærdige filer ligger i `.jellyupload` i film- og seriemappen og flyttes først på plads, når de er komplette.
- Under Indstillinger vælger du, hvor længe filen bliver på JellyUpload-maskinen efter en vellykket upload. Standard er, at den slettes straks. En dvd fylder typisk 4-8 GB, så hold øje med pladsen.
- Findes en fil i forvejen, bliver du spurgt, før den overskrives.
- Glemt adgangskode: stop programmet, slet `auth` i `data/settings.json`, og start igen.

## Udvikling

```bash
npm test
```
