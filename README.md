# WMS — Warehouse Management PWA for Solo Resellers

A lightweight, installable, offline-first inventory app for people selling on eBay, Etsy, etc. Single user, single device, no server required — everything lives in the browser's IndexedDB.

## Features

- **Scan to identify** — camera-based barcode scanning (or plug in a USB/Bluetooth scanner), with manual entry as a fallback
- **Item records** — photos, cost, source, date acquired, condition, quantity, notes, status (in stock / listed / sold)
- **Locations** — create and print location barcode labels, assign items to locations
- **Label printing** — generate and print barcodes for items or locations (Code128), sized for common thermal/sheet label stock
- **Putaway** — scan an item, scan a location, confirm
- **Picking** — build a pick list by scanning, print it, mark items picked
- **Reports** — inventory value, unit counts, aging buckets, oldest stock
- **Backup & restore** — export everything (including photos) to a single JSON file; restore by merging or full replace
- **Installable PWA** — add to home screen, works offline after first load

## Running it locally

No build step. Any static file server works:

```bash
npx serve .
# or
python3 -m http.server 8000
```

Then open the printed URL. For camera scanning to work, the browser generally requires either `localhost` or HTTPS.

## Deploying to GitHub Pages

1. Push this repo to GitHub.
2. In the repo, go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to `Deploy from a branch`, branch `main`, folder `/ (root)`.
4. Save. Your app will be live at `https://<your-username>.github.io/<repo-name>/`.
5. Open it on your phone and use "Add to Home Screen" to install it.

GitHub Pages serves over HTTPS, so camera scanning and the offline service worker will both work.

## Tech notes

- Plain HTML/CSS/JS, no build tools or frameworks — easy to read, easy to modify, easy to host anywhere.
- Data storage: IndexedDB (see `js/db.js`) — items, locations, photos (as Blobs), movement history, settings.
- Barcode scanning: [html5-qrcode](https://github.com/mebjas/html5-qrcode) (loaded via CDN).
- Barcode/label generation: [JsBarcode](https://github.com/lindell/JsBarcode) (loaded via CDN).
- Offline shell caching: `sw.js` (service worker), cache-first for app files, network-first for CDN libraries.
- Since the CDN libraries load over the network, the very first visit needs an internet connection. After that, the service worker caches the app shell for offline use.

## Backing up your data

Your inventory only exists on the device you're using. Go to **Settings → Export backup** regularly and save the file somewhere safe (cloud drive, email to yourself). To restore, go to **Settings → Restore from a backup file** and choose merge (add/update) or replace (wipe and restore).

## Project structure

```
index.html          App shell / entry point
manifest.json        PWA manifest
sw.js                 Service worker (offline caching)
css/styles.css        All styles
js/db.js               IndexedDB data layer
js/backup.js           Export/import
js/labels.js            Barcode label generation + printing
js/scanner.js            Camera + external scanner input
js/ui.js                  Shared UI helpers (toasts, modals, formatting)
js/views.items.js          Item list / detail / form
js/views.locations.js       Location list / detail / form
js/views.workflow.js         Putaway + picking flows
js/views.reports.js           Dashboard + reports
js/views.settings.js           Settings (backup/restore, label size)
js/app.js                       Router + bootstrap
```
