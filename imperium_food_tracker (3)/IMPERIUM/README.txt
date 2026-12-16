IMPERIUM app package

Open index.html for local preview. For full Progressive Web App installation and service-worker support, host this folder on HTTPS (or localhost).

Folder structure:
- index.html: app page
- manifest.webmanifest: install metadata
- sw.js: static asset service worker
- css/style.css: app styles
- js/app.js: app logic
- icons/: app icons

Note: the service worker caches the app shell only. It does not add authentication or secure cloud storage.
