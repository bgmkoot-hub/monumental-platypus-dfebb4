# Durfboot wordt Waterbus

Durfboot is een persoonlijk maakproject binnen TIMEDESK / Bennemans. De frameworkloze site behoudt de goedgekeurde Waterbus-beelden. `content/waterbus-basis.json` legt de herkomst van de oorspronkelijke restyling vast.

## Logboek en beeldbank beheren

Open **Beheer** in de voettekst. Activeer bij het eerste gebruik het beheeraccount met `bgmkoot@gmail.com` en een eigen wachtwoord, en bevestig het e-mailadres via de link in de inbox. Dezelfde pagina biedt wachtwoordherstel. Netlify Identity moet e-mailbevestiging blijven vereisen; alleen dit bevestigde beheeradres krijgt toegang tot de beheer-API. Bezoekers hebben geen account nodig.

- Kies **Logboek** voor een bouwverslag, werkzaamheden, techniek of een vaarverhaal. Kies **Beeldbank** voor foto’s, links en inspiratie. Een logboekitem kan tegelijk in de beeldbank verschijnen zonder tweede invoer of kopie.
- Voeg maximaal zes JPG-, PNG- of WebP-foto’s toe door ze te kiezen, te slepen of in het uploadvak te plakken. Nieuwe foto’s mogen samen per opslagactie maximaal 3 MB zijn. Geef elke foto een korte beschrijving.
- Voeg labels toe tijdens het schrijven en scheid ze met komma’s. Persoonlijke notities worden nooit via de openbare API teruggegeven. Nieuwe items zijn verborgen totdat **Openbaar tonen** is aangevinkt.
- De eerste collectie en het logboek beginnen leeg. De eerdere logboekgegevens bestonden alleen uit aankondigingen, niet uit gepubliceerde berichten.

## Techniek

De openbare pagina’s gebruiken HTML, CSS en JavaScript. `scripts/build.mjs` kopieert de bestanden naar `dist/` en bundelt de Identity-client voor `/beheer/`. De Netlify Function `netlify/functions/collectie.mts` bewaakt beheertoegang en zichtbaarheid. Netlify Database bewaart de items; Netlify Blobs bewaart de afbeeldingen. Netlify past de Drizzle-migratie bij de deploy toe. Een deploy-preview heeft een eigen database: inhoud uit de preview wordt niet mee gepubliceerd.

Node.js 22 of nieuwer. Installeer de afhankelijkheden met `npm ci`. Gebruik voor lokaal werk `netlify dev --port 8889`; test inloggen, e-mailbevestiging en permanente opslag in een Netlify-preview.

`/reserveren/` opent, net als voorheen, een e-mail of WhatsApp-bericht dat de bezoeker zelf verstuurt. Het aanvraagformulier slaat niets op. Een aanvraag is pas definitief na persoonlijke bevestiging.

## Herstelpunt

De broncode vóór de 2027-wijziging staat op commit `95d29a7`. Het toen live staande Netlify-deploy-ID was `6aeb68494f30c6ace0216bc3`; dit herstelpunt bevat ook de sociale links die nog niet in de startbranch stonden. De toenmalige site had geen logboek- of beeldbankdata om te herstellen.
