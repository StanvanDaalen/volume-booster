# Mijn Volume Booster

Chrome-extensie met volume tot 600% en automatisch toegepaste instellingen per website. Geen buildstap of externe dependencies nodig.

## Functies

- Volume van 0 tot 600%, met snelknoppen voor 100/150/200/300/400%.
- Basregeling (-10 tot +15 dB), stem/dialoog (+0 tot +12 dB) en een inschakelbare compressor/limiter.
- Per website aan/uit en eigen geluidsinstellingen.
- Modus voor alleen gekozen websites of alle websites met standaardinstellingen en uitzonderingen.
- Beheer van opgeslagen websites via de instellingenpagina.
- Volumebadge en sneltoetsen: Alt+Shift+Omhoog/Omlaag (25 procentpunten) en Alt+Shift+M (aan/uit).
- Instellingen via Chrome storage.sync. Bij eerste installatie staat disneyplus.com aan met 250% volume en +4 dB stem.

## Installeren

1. Download of clone deze repository naar een vaste map en pak een eventuele ZIP uit.
2. Open `chrome://extensions` en schakel Ontwikkelaarsmodus in.
3. Kies **Uitgepakte extensie laden** en selecteer de map met `manifest.json`.
4. Zet de extensie vast via het puzzelstukje en ververs bestaande videotabbladen.

Bewaar de map zolang de extensie is geïnstalleerd. Na een code-update klik je op herladen bij de extensie en ververs je de betreffende websites.

## Werking en beperkingen

De extensie verwerkt HTML-audio/video via de Web Audio API. Er wordt geen tabbladopname gebruikt. Daardoor zijn automatisch toegepaste site-instellingen mogelijk, maar niet iedere mediabron kan worden versterkt. Herkende cross-origin bronnen zonder CORS worden overgeslagen; een reeds aangesloten element dat later een andere bron krijgt wordt niet opnieuw gecontroleerd. De volumebadge toont het ingestelde percentage, niet of audio daadwerkelijk wordt verwerkt.

Instellingen gelden per hostname; `www.` wordt genegeerd. Andere subdomeinen zijn aparte websites. De limiter vermindert pieken, maar garandeert geen vervormingsvrij geluid. Bij 100% en zonder bas-/stemaanpassing wordt een nieuw media-element niet aangesloten, ook als de limiter aanstaat.

Export/import, een overzicht van spelende tabbladen en een handmatige tab-capture-fallback zijn niet inbegrepen. Alle site-instellingen staan in één storage.sync-item; de opslaglimieten van Chrome gelden. Gelijktijdige wijzigingen vanuit meerdere vensters kunnen elkaar overschrijven.

## Privacy en rechten

De extensie bevat geen analytics of externe serververbinding. `storage` bewaart instellingen; `tabs` leest de actieve website en werkt badges bij; toegang tot websites is nodig om de audio-engine in pagina's en frames te laden. Chrome kan instellingen via de ingeschakelde browsersynchronisatie synchroniseren.

## Controle

De JavaScript-bestanden zijn met `node --check` gecontroleerd. De gebruiker heeft gemeld dat de extensie werkt. Er is geen volledige compatibiliteitstest van alle websites, browsers of mediabronnen uitgevoerd.

