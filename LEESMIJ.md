# Website Minke Elisa Brands

De website van Minke Elisa Brands (minkeelisabrands.nl): choreografie, producties en workshops.
Gewone webpagina's, zonder CMS of abonnement. Bij elke wijziging op GitHub zet Cloudflare Pages de site vanzelf online.

## Waar staat wat?

| Wat je wilt aanpassen | Bestand |
|---|---|
| Homepage | `src/_data/home.json` |
| Teksten van een pagina (Minke Elisa Brands, Producties, Workshops (met de drie groepen), Dans Atelier 42, Contact) | `src/_data/paginas/<pagina>.json` |
| Producties (titel, jaar, tekst, foto's, video) | `src/_data/producties.json` |
| Workshops (groep, titel, tekst, foto's) | `src/_data/workshops.json` |
| Naam, menu, e-mailadres, social media | `src/_data/site.json` |
| Foto's en pdf's | `src/img/` |
| Kleuren en lettertype | `src/css/site.css` (bovenaan) |

Een pagina bestaat uit **secties**. Soorten: `hero`, `tekst`, `foto-tekst`, `kaarten`, `fotos`, `video`, `uitklap`, `knoppen`,
`contactformulier` (alleen een mailknop naar het adres in `site.json`), `kaart`, en de lijsten `lijst-producties`, `lijst-workshops` (met `groep`: `scholen`, `bedrijven` of `particulieren`). De lijsten halen hun inhoud uit de bestanden hierboven.

Een productie of workshop krijgt vanzelf een eigen pagina: `/producties/<slug>/` en `/workshops/<slug>/`.
Een foto is een pad (`"/img/foto.jpg"`) of `{ "src": "/img/foto.jpg", "alt": "omschrijving" }`.
Met `"heel": true` wordt een foto in het fotoraster niet bijgesneden (handig voor een krantenknipsel).
Extra velden voor het bijsnijden: bij een productie `"fotoStaand"`, `"tegelPositie"` en `"videobalk"`,
bij een `foto-tekst` `"fotoStaand"` en bij de `hero` `"titelVerborgen"` (als de naam al in de foto staat).
Video: `{ "url": "https://vimeo.com/123456" }` of een YouTube-adres.

## Bekijken op je eigen computer

```
npm install
npm start
```
Open daarna http://localhost:8080.

## Feedback geven (testers)

Opmerkingen over de website geef je op het testadres, niet op de echte site:
https://acceptatie.minke-website.pages.dev

1. Klik rechtsonder op **💬 Opmerking**, klik het onderdeel aan waar je opmerking over gaat (of kies "Hele pagina") en typ je opmerking.
   Er gaat vanzelf een schermafbeelding mee. Je kunt ook een bijlage meesturen (bijv. een document met nieuwe tekst of een foto), max. 3 bestanden van 5 MB.
2. De eerste keer vul je je naam en de toegangscode in; je browser onthoudt ze.
3. Elke opmerking wordt een ticket (GitHub-issue met label `feedback`). Claude verwerkt het automatisch op het testadres, meestal binnen een paar minuten.
4. Volg alles op het feedbackbord: https://acceptatie.minke-website.pages.dev/feedback/
   - Kolommen: Nieuw / in behandeling, Klaar om te testen, Akkoord, Afgerond.
   - Stelt Claude een vraag, dan beantwoord je die op het bord.
   - Bij "Klaar om te testen": kijk op het testadres en klik **Akkoord**, of **Klopt nog niet** met een korte toelichting. Dan gaat Claude verder.
   - Wat je niet meer wilt zien: **Archiveren**. Afgeronde tickets gaan na een dag vanzelf naar het archief.
5. Zijn alle open tickets akkoord, klik dan **Testronde afronden**: alle wijzigingen gaan in één keer live.

De knop en het bord werken alleen op testadressen (`*.pages.dev`), nooit op minkeelisabrands.nl.

Techniek: `src/js/feedback.js` (knop), `src/feedback.njk` (bord), `functions/api/` + `lib/feedback.js` (Cloudflare),
`.github/workflows/feedback-claude.yml` (Claude; secret `CLAUDE_CODE_OAUTH_TOKEN`, abonnement van Toon; bijlagen via `.github/scripts/bijlagen.py`),
`.github/workflows/vangnet-live-zetten.yml` (elk uur: blijft een testronde half hangen, dan wordt hij afgemaakt).
Instellingen in Cloudflare Pages (Production én Preview, als Secret): `GITHUB_TOKEN` en `FEEDBACK_CODE`; optioneel `PRODUCTIE_URL`.
