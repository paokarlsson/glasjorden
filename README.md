# Glasjorden

Rikta mobilen mot golvet och se vad som finns på andra sidan jorden.

Webbappen **Rakt igenom** visar jorden som om den vore av glas. Kompassen och gyrot avgör vart du pekar, och appen räknar ut var en rak linje genom klotet kommer ut.

**Prova:** https://paokarlsson.github.io/glasjorden/

## Vad den gör

- **Glasjorden:** satellitbilder av jorden sedd inifrån, med dag, natt och stadsljus i realtid. Över 200 kända platser, ett femtiotal sjöar och nästan 5 000 städer, som dyker upp stegvis när man zoomar in.
- **Kikaren:** håll still på en plats så zoomar vyn in och visar avstånd, lokal tid och en kort faktarad.
- **Gissa riktningen:** peka dit du tror att en plats ligger och se hur många grader fel du hade. För en till fyra spelare.

Appen utgår från platsen där du är, om du tillåter det. Positionen används bara i webbläsaren. Du kan också välja en stad själv.

Utan sensorer, till exempel på en dator, drar man för att titta runt.

## Köra lokalt

Det finns inget byggsteg och inga beroenden att installera.

```sh
python3 -m http.server 8000
```

Öppna sedan http://localhost:8000. Mobilens sensorer kräver https, så testa kompass och gyro via GitHub Pages.

## Filer

| Fil | Innehåll |
| --- | --- |
| `index.html` | Sidan och all CSS |
| `app.js` | Geometri, sensorer, WebGL, kikaren och spelet |
| `platser.js` | De kända platserna med fakta |
| `stader.json` | Städer för sökning och för att välja var du står |
| `missvisning.js` | Magnetisk missvisning, för att rätta kompassen |
| `jord.jpg`, `ljus.jpg` | Jorden på dagen och stadsljus på natten |
| `musik.mp3` | Bakgrundsmusik, tonad i början och slutet för att loopa mjukt |
| `kust.jpg`, `granser.jpg` | Avståndsfält för skarpa kustlinjer och gränser |

Lägg till en egen plats genom att lägga en rad i `platser.js` (`PLATSER` syns alltid, `FLER` och `SJOAR` när man zoomar in): namn, landskod, latitud, longitud, tidszon, sort och fakta.

## Källor

- Satellitbilder: NASA Blue Marble och Earth at Night, via [three-globe](https://github.com/vasturiano/three-globe)
- Kustlinjer, sjöar och gränser: [Natural Earth](https://www.naturalearthdata.com/)
- Städer: [GeoNames](https://www.geonames.org/), CC BY 4.0
- Magnetfält: World Magnetic Model 2025, NOAA/NCEI
- Typsnitt: Familjen Grotesk
- Musik: Glass Planet Wonder, gjord med Suno
