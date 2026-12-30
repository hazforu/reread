# Reread

A private, local viewer for your Instagram JSON chat exports. Everything stays on your device—nothing is uploaded.

## Setup

Requires Node.js 20.19+ and a modern browser (Chrome/Edge for saved folder reopen; Firefox/Safari supported via folder picker fallback).

```bash
npm install
npm run web
```

To build a static site for hosting (Vercel, Netlify, GitHub Pages):

```bash
npm run build
```

## Use

1. Unzip your Instagram export (JSON). If split across multiple ZIPs, extract them into one folder.
2. Open the app, click **Choose export folder**, and pick that folder.
3. Tap a message to copy, star, pin, or view its timestamp. Open **Details** for themes, wallpaper, saved messages, media/reels/links, and the **Message on Instagram** shortcut.
