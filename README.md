# Reread

A private, local viewer for your Instagram JSON chat exports. Everything stays on your device—nothing is uploaded.

## Setup

Requires Node.js 20.19+ and a modern browser.

```bash
npm install
npm run web
```

To build a static site for hosting (Vercel, Netlify, GitHub Pages):

```bash
npm run build
```

## Use

1. Download your Instagram export (JSON format).
2. Click **Choose export folder** (unzipped folder) or **Import ZIP file(s)** directly—multiple split ZIPs are supported.
3. Use the inbox search bar to search chats or messages across all conversations.
4. Tap a message to copy, star, pin, or view its timestamp. Open **Details** for themes, wallpaper, saved messages, voice notes, media/reels/links, and the **Message on Instagram** shortcut.
5. Open **Settings** in the inbox to set a 4-digit passcode lock or backup/restore your preferences, avatars, pins, and saved messages.
