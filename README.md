# Garage Tracker

PWA per tenere sotto controllo le scadenze di auto e scooter: assicurazione, bollo, revisione, cambio gomme (e "altro").

- Nessun build, nessuna dipendenza: HTML + CSS + JS puro.
- Funziona offline (service worker) e si installa sulla Home del telefono.
- I dati restano nel `localStorage` del dispositivo. **Non sono nel repo.**
- Backup e ripristino da menu (⋯) con export/import JSON.
- Pulsante **Rinnova**: sposta la scadenza in avanti della ricorrenza impostata (es. bollo +12 mesi, revisione +24).

## Pubblicazione su GitHub Pages

1. Settings → Pages → Source: `Deploy from a branch` → `main` / `(root)`.
2. Apri `https://davidedg87.github.io/garage-tracker/` dal telefono.
3. Aggiungi alla schermata Home (Safari: Condividi → Aggiungi a Home; Chrome: menu → Installa app).

> Con un account GitHub gratuito Pages richiede che il repo sia pubblico: nel repo ci sono solo codice e icone, mai i tuoi dati.

## Aggiornare l'app

Dopo una modifica ai file incrementa `CACHE` in `sw.js`, così i telefoni scaricano la nuova versione.

## Idee future

- Notifiche/promemoria (calendario `.ics` o Web Push)
- Sincronizzazione dati su un repo privato `garage-tracker-data`
- Storico dei rinnovi e costi (assicurazione, bollo)
