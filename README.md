# Shpongleland

Et lite rollespill for Android i gammel MMO-stil, satt i landet bak lukkede øyelokk. Du går rundt på et flislagt kart, trener ferdigheter, samler, smir, lager mat, kjemper og løser oppdrag, mens en generativ fløyte spiller psy-chill i bakgrunnen.

Verdenen vises i lavpoly-3D med roterbart kamera, dag og natt, tåke og lys. Spillet har også en klassisk 2D-visning, som brukes automatisk på enheter uten WebGL.

> Uoffisielt fanprosjekt inspirert av musikken til Shpongle. Ikke tilknyttet eller godkjent av artistene. All grafikk og lyd er laget for spillet.

## Innhold

- **Elleve ferdigheter:** Angrep, Styrke, Forsvar, Helse, Bevissthet, Vedhogst, Bålbrenning, Fiske, Matlaging, Gruvedrift og Smiing. Nivå 1–99 med erfaringspoeng.
- **Verden:** Shpongleby med banken Rom 23, Tedøs-handelen, Molekylsmia, kjøkkenet og Bevissthetsmuseet. Rundt byen ligger Dorset-gården, Sporeskogen, Botaniske dimensjoner, Havet av salig bevissthet, Fløytefruktelva, Molekylgruvene, Fraktalskogen, Stjernefjellet, Myra bak lukkede øyelokk og Dampryktenes gravlund.
- **Vesener:** sporerotter, kosmiske høner, fraktalgriser, sporetroll, periskopvesener og lysdrakter. Øverst på Sannhetens guddommelige topp venter Hjernen i fisketanken.
- **Seks oppdrag:** Sporeplagen, Molekylsjonglørens lærling, En ny måte å si hurra på, Damprykter, Det tredje øyet og Hjernen i fisketanken.
- **System:** sekk med 28 plasser, bank med søk, to butikker, seks utstyrsplasser (også kappe og hals), kampstiler, minikart, veiledning for nye spillere og automatisk lagring med reservekopi.
- **3D-grafikk:** egen WebGL-motor uten biblioteker. Terreng med høyder, bygninger med tak som forsvinner når du går inn, animerte figurer, dag og natt, partikler og tre kvalitetsnivåer.
- **Lyd:** generativ musikk som skifter stemning etter område, lyder i omgivelsene og egne volumkontroller.
- **Generert i sanntid:** all grafikk og lyd lages med kode mens du spiller, uten bilde- eller lydfiler.

## Kontroller

| Handling | Slik gjør du det |
|---|---|
| Gå | Trykk på bakken eller på minikartet |
| Gjøre det vanligste (hogge, fiske, snakke, angripe) | Trykk på tingen eller personen |
| Se alle valg, også «Undersøk» | Hold fingeren inne (høyreklikk på PC) |
| Bruke en ting på noe | Trykk «Bruk» på tingen i sekken, og trykk så på målet |
| Zoome | Knip med to fingre, bruk + og − ved minikartet, eller rulle med musehjulet |
| Snu kameraet (3D) | Dra med én finger, vri med to fingre, eller bruk piltastene |
| Peke kameraet mot nord | Trykk på N ved minikartet |
| Løpe | Trykk på løpe-kulen øverst til venstre |
| Tilbake-knappen | Lukker menyer og vinduer. Ellers legges spillet i bakgrunnen |

## Bygge APK-en

Du trenger JDK 17 eller nyere og Android SDK med plattform 35.

```bash
# fortell Gradle hvor Android SDK ligger
echo "sdk.dir=/sti/til/android-sdk" > local.properties
./gradlew assembleRelease
```

APK-en havner i `app/build/outputs/apk/release/app-release.apk`. Release-bygget er signert med feilsøkingsnøkkelen, slik at det kan installeres direkte. Før en eventuell publisering i Google Play må du bytte til din egen signeringsnøkkel i `app/build.gradle.kts`.

Installer på en telefon med USB-feilsøking slått på:

```bash
adb install -r app/build/outputs/apk/release/app-release.apk
```

## Innstillinger og lagring

Under tannhjulet kan du velge 3D eller klassisk 2D, grafikkvalitet, dag og natt og volum for musikk og effekter. Spillet lagrer automatisk. Med «Eksporter lagring» får du en kode du kan ta vare på eller flytte til en annen enhet med «Importer lagring».

## Spille i nettleseren

Hele spillet ligger i `app/src/main/assets/www` og fungerer også i en vanlig nettleser:

```bash
cd app/src/main/assets/www
python3 -m http.server 8000
# åpne http://localhost:8000
```

## Oppbygging

| Fil | Innhold |
|---|---|
| `www/js/data.js` | Ferdigheter, gjenstander, oppskrifter, vesener, personer og oppdrag |
| `www/js/world.js` | Kartet, som lages med en fast frøverdi (112 × 96 fliser) |
| `www/js/art.js` | 2D-grafikk: bakke, objekter, figurer og ikoner |
| `www/js/gl.js` | WebGL-kjernen: matriser, mesh-bygger, shadere og teksturer |
| `www/js/models.js` | Lavpolymodeller: terreng, vann, bygninger, trær, steiner, figurer og vesener |
| `www/js/render3d.js` | 3D-visningen: kamera, lys, dag og natt, partikler, animasjon og plukking |
| `www/js/render2d.js` | Den klassiske 2D-visningen |
| `www/js/game.js` | Spillogikken: ticks på 600 ms, stifinning, kamp, ferdigheter, samtaler og lagring |
| `www/js/audio.js` | Lydeffekter, omgivelseslyder og generativ musikk med WebAudio |
| `www/js/ui.js` | Felles overlegg, berøring, paneler, dialoger, innstillinger og oppstart |
| `tests/logic.test.js` | Logikktester som kjøres med Node |
| `MainActivity.java` | WebView som serverer spillet lokalt fra appen, i fullskjerm og liggende format |

Appen trenger ikke internett. Filene serveres fra `https://appassets.androidplatform.net` inne i appen, slik at lagringen fungerer som i en nettleser.

## Tester

Logikktestene trenger bare Node 20 eller nyere:

```bash
npm run check   # syntakssjekk av alle skript
npm test        # verden, stifinning, kamp, oppdrag, butikker, bank og lagring
```

GitHub Actions kjører testene og bygger APK-en ved hver push (se `.github/workflows/ci.yml`). Den ferdige APK-en kan lastes ned fra kjøringen.

## Skrifter

Spillet bruker skriftene [Shrikhand](https://fonts.google.com/specimen/Shrikhand) av Jonny Pinhorn og [Nunito](https://fonts.google.com/specimen/Nunito) av The Nunito Project Authors. Begge er lisensiert under SIL Open Font License 1.1. Lisenstekstene ligger ved siden av skriftfilene i `app/src/main/assets/www/fonts/`.
