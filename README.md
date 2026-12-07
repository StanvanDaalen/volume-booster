# Mijn Volume Booster

Chrome-extensie met volume tot 600% en automatisch toegepaste instellingen per website. Geen buildstap of externe dependencies nodig.

## Functies

- Volume van 0 tot 600%, met snelknoppen voor 100/150/200/300/400%.
- Basregeling (-10 tot +15 dB), stem/dialoog (+0 tot +12 dB) en een limiter tegen kraken met drie standen: Uit, Auto (standaard: alleen boven 150%) en Aan.
- **Nachtmodus** (uit/licht/sterk, alleen als je hem zelf per site kiest): compressie die zachte dialoog luider en harde scènes zachter maakt. Handig bij films met een groot verschil tussen zacht en hard, zoals op Disney+.
- **Status in het pop-upje**: laat zien hoeveel video/audio op de pagina gevonden en versterkt is, wat is overgeslagen (en waarom), en of je eerst in de pagina moet klikken.
- Per website aan/uit en eigen geluidsinstellingen.
- Modus voor alleen gekozen websites of alle websites met standaardinstellingen en uitzonderingen.
- Beheer van opgeslagen websites via de instellingenpagina.
- Werkbalk-icoon in dezelfde stijl als de Stream Deck-dials: staat de booster aan, dan staat het percentage groot in het icoon met een volumebalkje eronder. Sneltoetsen: Alt+Shift+Omhoog/Omlaag (25 procentpunten) en Alt+Shift+M (aan/uit).
- Instellingen via Chrome storage.sync, met een eigen opslagsleutel per website (geen limiet van 8 KB voor alle sites samen). Bij eerste installatie staat disneyplus.com aan met 250% volume en +4 dB stem. Nachtmodus gaat nooit vanzelf aan: die kies je altijd zelf per site.

## Wijzigingen

- **1.2.1** – limiter met drie standen (Uit / Auto / Aan); standaard Auto, dus uit tot en met 150%.
- **1.2.0** – compacter pop-upje zonder scrollen (sitelogo, naam en aan/uit op één regel; snelknoppen 100–600%); kaarten in de stijl van de Stream Deck-dials; percentage in het werkbalk-icoon in plaats van een badge; nachtmodus nooit meer automatisch aan.
- **1.1.1** – nieuw icoon in Stream Deck-stijl (speaker gecentreerd).
- **1.1.0** – nachtmodus, status in het pop-upje, opslag per website (met automatische migratie).
- **1.0.0** – eerste versie.

## Installeren

1. Download of clone deze repository naar een vaste map en pak een eventuele ZIP uit.
2. Open `chrome://extensions` en schakel Ontwikkelaarsmodus in.
3. Kies **Uitgepakte extensie laden** en selecteer de map met `manifest.json`.
4. Zet de extensie vast via het puzzelstukje en ververs bestaande videotabbladen.

Bewaar de map zolang de extensie is geïnstalleerd. Na een code-update klik je op herladen bij de extensie en ververs je de betreffende websites.

## Werking en beperkingen

De extensie verwerkt HTML-audio/video via de Web Audio API. Er wordt geen tabbladopname gebruikt. Daardoor zijn automatisch toegepaste site-instellingen mogelijk, maar niet iedere mediabron kan worden versterkt. Herkende cross-origin bronnen zonder CORS worden overgeslagen; een reeds aangesloten element dat later een andere bron krijgt wordt niet opnieuw gecontroleerd. Het werkbalk-icoon toont het ingestelde percentage; of audio echt wordt verwerkt zie je in de status in het pop-upje.

Instellingen gelden per hostname; `www.` wordt genegeerd. Andere subdomeinen zijn aparte websites. De limiter vermindert pieken, maar garandeert geen vervormingsvrij geluid. Bij 100% en zonder bas-, stem- of nachtmodusaanpassing wordt een nieuw media-element niet aangesloten, ook als de limiter op Aan staat.

Export/import, een overzicht van spelende tabbladen en een handmatige tab-capture-fallback zijn niet inbegrepen. Elke site heeft een eigen storage.sync-item (Chrome staat maximaal 512 items toe). Instellingen uit versie 1.0 worden bij de update automatisch omgezet.

## Privacy en rechten

De extensie bevat geen analytics of externe serververbinding. `storage` bewaart instellingen; `tabs` leest de actieve website en werkt het werkbalk-icoon bij; `favicon` toont het logo van een site; toegang tot websites is nodig om de audio-engine in pagina's en frames te laden. Chrome kan instellingen via de ingeschakelde browsersynchronisatie synchroniseren.

## Controle

De JavaScript-bestanden zijn met `node --check` gecontroleerd. De opslaglogica (inclusief migratie vanaf 1.0) is met een nagebootste storage getest en de audio-engine in een browserpagina met een testgeluid. De gebruiker heeft gemeld dat versie 1.0 werkt. Er is geen volledige compatibiliteitstest van alle websites, browsers of mediabronnen uitgevoerd.
