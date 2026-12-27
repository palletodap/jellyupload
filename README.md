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

## Godt at vide

- `data/settings.json` indeholder SFTP-adgangskode og API-nøgler i klartekst, kun læsbar for ejeren. Del den ikke.
- Siden bruger almindelig HTTP. Brug den på hjemmenetværket eller gennem VPN/Tailscale, ikke åbent på internettet.
- Afbrudte uploads genoptages. Lukkede du browseren undervejs, så træk den samme fil eller mappe ind igen.
- Ufærdige filer ligger i `.jellyupload` i film- og seriemappen og flyttes først på plads, når de er komplette.
- Findes en fil i forvejen, bliver du spurgt, før den overskrives.
- Glemt adgangskode: stop programmet, slet `auth` i `data/settings.json`, og start igen.

## Udvikling

```bash
npm test
```

Næste trin er rip fra dvd-drev, koblet på den samme kø.
