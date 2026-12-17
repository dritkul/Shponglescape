# Endringslogg

## 1.1 – 2026-12-17

### Grafikk
- Ny 3D-visning i lavpoly-stil med egen WebGL-motor: terreng med høyder og klipper, vann med bølger og skum, bygninger med vegger og tak, trær, steiner, rekvisitter, figurer og vesener.
- Kameraet kan roteres, vippes og zoomes med fingre, mus og piltaster. N-knappen ved minikartet snur kameraet mot nord, og minikartet roterer med kameraet.
- Dag og natt med sol, måne, stjerner og en spiralgalakse. Lykter, sopp og ovner lyser om natta.
- Tak forsvinner når du går inn i et hus.
- Partikler: sporer, ildfluer, gnister, røyk og noter.
- Tre kvalitetsnivåer og automatisk tilpasning av oppløsningen.
- Den klassiske 2D-visningen finnes fortsatt, og brukes automatisk hvis WebGL mangler eller 3D feiler.

### Innhold
- To nye oppdrag: «Damprykter» med gravlundsvokteren Dagny, og «Det tredje øyet» med kuratoren Vera i Bevissthetsmuseet.
- Nye utstyrsplasser for kappe og hals. Nye gjenstander: Spiralkappe, Dampkappe og Tredje øye-amulett.
- Olas fiskebu, som betaler bedre for fisk.
- Veiledning i seks steg for nye spillere.

### Lyd
- Musikken skifter stemning etter område: by, skog, vann, fjell, gravlund og gruve.
- Lyder i omgivelsene: fugler, bølger, vind, sirisser om natta og drypp i gruvene.
- Egne volumkontroller for musikk og effekter.

### Brukervennlighet
- Søk i Rom 23 og knappen «Sett inn utstyret».
- Lange replikker over figurene brytes over flere linjer.
- Disker og benker foran en person stjeler ikke lenger trykket.

### Robusthet
- Lagring versjon 2 med automatisk oppgradering av gamle lagringer og en ekstra reservekopi.
- Eksport og import av lagringskode.
- Vennlig feilmelding hvis noe krasjer, og spillet lagres først.
- Android: hvis WebView-prosessen dør, startes spillet på nytt i stedet for at appen krasjer.
- Logikktester med Node og GitHub Actions som tester og bygger APK-en.

## 1.0

- Første versjon: elleve ferdigheter, fire oppdrag, bank, butikk, kamp, minikart og generativ musikk i Shpongleland.
