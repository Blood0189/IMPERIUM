# IMPERIUM

Personal command system: habit tracking, missions, focus timer, and the Food & Nutrition tracker.

## Put it on GitHub Pages
1. Upload everything in this folder (index.html, sw.js, manifest.webmanifest, css/, js/, icons/) to the **top level** of your repository.
2. Settings -> Pages -> Branch `main` / `(root)` -> Save.
3. Open `https://YOUR-USERNAME.github.io/REPO-NAME/` and install it as an app from the browser menu.

## Sync between devices (optional)
Settings -> Sync across devices. Needs a free Firebase Realtime Database with these rules:

    {"rules":{"sync":{"$code":{".read":true,".write":true}}}}

Food records are merged one by one, so entries made offline on two devices are both kept.

## AI food scanner (optional)
Food -> AI scanner. Photo analysis only works after you connect an image-recognition service: a Google AI Studio (Gemini) key, or a Claude API key.
The key stays on that device only. Without it, the scanner does not analyze anything.

All nutrition values in the food database are rough estimates. You can correct any of them.
