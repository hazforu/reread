<p align="center">
  <img src="./assets/icon.png" alt="Reread app icon" width="96" height="96" />
</p>

<h1 align="center">Reread</h1>

<p align="center">
  <strong>Reread old or deleted Instagram chats from any JSON export — clean, searchable, and offline.</strong>
</p>

<p align="center">
  <a href="https://reread-dm.vercel.app"><strong>Live App · reread-dm.vercel.app</strong></a>
  &nbsp;·&nbsp;
  <span>100% Client-Side</span>
  &nbsp;·&nbsp;
  <span>Zero Uploads</span>
  &nbsp;·&nbsp;
  <span>Installable PWA</span>
</p>

---

Reread opens Instagram JSON exports — from your own account or a friend's copy — directly inside your browser and renders them like familiar Instagram DMs dark mode. Every message, photo, video, voice note, GIF, and edit stays strictly on your device.

## Features

### Import & Local Saved Accounts
- **Direct ZIP & folder import (JSON + HTML)** — open unzipped folders or one/multiple split `.zip` archives directly (streaming index read via `@zip.js/zip.js`, built for multi-GB phone exports). Supports `message_*.html` exports too, though **JSON is recommended** for faster loading, exact timestamps, and richer metadata.
- **Named local accounts (workspaces)** — save multiple Instagram exports locally (e.g. `Main IG`, `Old Account`), each with its own isolated `me`, hidden chats, merges, nicknames, avatars, wallpapers, themes, pins, and saved messages.
- **Persistent reopen & multi-source append** — on Chrome (desktop/Android), adding a 2nd or 3rd ZIP/folder appends to that account's saved handles so reopening brings back the full set.
- **Safe deletion & inline rename** — rename saved accounts inline; delete requires long-press + confirmation (never deletes your original ZIP/folder files).
- **Automatic legacy migration** — existing single-account browser data migrates cleanly into your first saved account without losing edits.

### Smart Cleaning, Merging & Perspective Switching
- **Name-change-safe notification filter** — removes Instagram notification filler (`liked a message`, `reacted ❤️ to your message`, `sent a reel`, `sent an attachment`, multiline reel boilerplate captions, `unsent a message`, `removed a reaction`, story mentions/replies, etc.) even when someone changed their display name, username, or nickname, while preserving real human messages.
- **Collapsed edited messages** — stacks Instagram `(edited)` rows into one clean bubble with a subtle `Edited` label and **Earlier versions** history inside the tap sheet.
- **HTML timezone alignment** — parses timezone-less Instagram HTML timestamps in Pacific Time (`America/Los_Angeles`, PST/PDT) and auto-aligns offsets when merging HTML + JSON so overlapping messages never duplicate across timezones.
- **Safe manual merging** — merge two or more chats (including **HTML + JSON**) from **Details** or via **long-press multi-select** in the inbox (with participant mismatch warnings, date range preview, smart duplicate removal — 2.5s for JSON↔JSON, 60s for HTML↔JSON preferring exact JSON timestamps — reaction preservation, and **Undo merges** in Settings).
- **No unsafe auto-merge** — threads stay keyed by their unique export folder ID so multiple `"Instagram User"` accounts never collide.
- **Multi-part & cross-ZIP stitching** — colliding `message_1.json` files across merged exports or split ZIPs stitch together instead of overwriting each other.
- **Perspective switcher (`Which name is you?`)** — flip message sides anytime with saved avatar previews; ignores `Meta AI` in 1-on-1 DMs and keeps nicknames, `@usernames`, and avatars scoped to the other person's perspective (`<threadId>::<otherPerson>`).

### Instagram-Style Chat Experience
- **Dark slate UI** — floating header, pill archive bar, rounded grouped bubbles, emoji reactions, and desktop framing.
- **6 chat themes + custom wallpaper** — Classic, Love (with blurred bokeh hearts), Ocean, Sunset, Forest, and Mono — complete with a live preview sheet and custom background image support.
- **Group chat polish** — per-sender names and avatars, subtle centered system events (`pinned a message`, `changed the group name`, `set the nickname`, `joined the group`, etc.).
- **Swipe-left for timestamps** — smooth 60fps CSS-variable gesture showing exact message times without re-rendering message bubbles.
- **Bottom message action sheet** — tap a message to **Copy** (with HTTP/non-HTTPS fallback), **Save/Star**, or **Pin** with zero layout jump.
- **Pinned banner & Saved tab** — jump straight to pinned messages or browse all starred messages inside **Details**.
- **Instagram DM shortcut** — add a `@username` to open `ig.me/m/<username>` or their Instagram profile in one tap.
- **Scroll-preserving infinite history** — loads large chats in smooth chunks without jumping your reading spot when scrolling up.

### Media, Reels, GIFs & Voice Notes
- **Borderless reel & post cards** — lazy-loaded, cropped live Instagram covers (`IntersectionObserver` + `ResizeObserver`), creator handle, reactions, quick open/copy buttons, and a full-width modal embed player.
- **Direct GIF & transparent sticker rendering** — renders Giphy `/gifs/`, `/stickers/`, `/clips/`, `/embed/`, Tenor, direct `.gif`/`.webp`/`.mp4` URLs, and local stickers/GIFs with transparent backgrounds (no dark box behind PNG/WebP/GIF stickers) and automatic host fallback.
- **Custom voice note player** — waveform bars with tap-to-seek, live duration sync, single-track playback (pausing previous audio automatically), and a dedicated **Voice Notes** tab.
- **Emoji reaction polish** — ensures bare heart reactions render in color (`❤️`) on Android Chrome.
- **Photos, grids, videos & call logs** — 4-photo grids, missing-file placeholders, audio/missed call bubbles, and a fullscreen media viewer with keyboard arrow navigation.
- **Swipeable Details tabs** — `Media | Reels | Voice | Links | Saved` with horizontal touch swipe.

### Search, Lock & Clean Backups
- **Global & in-chat search** — search chats or message text across every visible thread with highlighted matches, **date filter**, and **`Newest first` / `Oldest first`** sorting.
- **Export full backup (ZIP)** — exports **only visible chats** (removed chats excluded) as cleaned, merged Instagram-format JSON plus all referenced photos, videos, voice notes, GIFs, stickers, avatars, wallpapers, and edits inside `reread-backup.json`. Uses `level: 0` store mode, live `MB`/`GB` progress, and streams directly to disk on desktop Chrome. Re-importing restores your customizations automatically and lets you merge future exports right on top.
- **Settings JSON (`Export · Import`)** — lightweight file to export or import nicknames, `@usernames`, themes, pins, stars, avatars, wallpapers, and `me` (portable across accounts).
- **Per-chat JSON export** — export any single merged chat with grapheme-safe emojis.
- **4-digit passcode lock** — SHA-256 hashed locally with touch keypad and keyboard support.

### Mobile & Desktop Polish
- **Unified loading overlay & fast parsing** — centered blurred spinner card with live progress for opening, adding, merging, undoing merges, restoring backups, removing accounts, and exporting full ZIPs, backed by parallel batch parsing and fast regex guards.
- **Minimal Settings sheet** — clean, flat, monochrome Settings menu covering account switching, passcode lock, merge undo, hidden chat restore, full ZIP backup, settings JSON, and closing chats.
- **Installable PWA** — high-res `180×180`, `192×192`, and `512×512` icons, `manifest.json`, and matching `#090b0e` theme/splash colors.
- **Native-feeling phone UX** — disabled accidental text selection/callouts on UI chrome and long-press rows (while keeping desktop message selection and keyboard focus rings).
- **Phone Back button navigation** — LIFO `popstate` stack closes overlays, sheets, viewers, and chats in exact order.

## Live App

Open **[https://reread-dm.vercel.app](https://reread-dm.vercel.app)** on your phone or desktop. Add it to your home screen for the standalone app experience.

> All data stays inside your browser (`localStorage` + IndexedDB). Clearing browser site data removes saved accounts and edits, never your original ZIP or folder files.

## Run Locally

Requires Node.js 20.19+ and a modern browser.

```bash
npm install
npm run web
```

Open `http://localhost:8081`.

### Production Build

```bash
npm run build
```

Exports a static site to `dist/` ready for Vercel (`vercel.json` included), Netlify, or GitHub Pages.

## How to Use

1. Request your Instagram data export (**JSON recommended**; HTML is also supported — from your account or a friend's copy of the chat).
2. Click **Choose export folder** or **Import ZIP file(s)** — split multi-ZIP exports are supported.
3. Open **Which name is you?** in the inbox header to set your perspective, or long-press chats to merge or remove them.
4. Open any chat to theme it, swipe left for timestamps, tap messages to copy/star/pin, or open **Details** for media, reels, voice notes, links, saved messages, and nicknames.
5. Open **Settings** to switch/rename saved accounts, lock the app with a 4-digit passcode, restore hidden chats, undo merges, or download an **Export clean backup ZIP**.

## Browser Notes

- **Chrome / Edge (desktop & Android):** persists file/folder handles locally for one-tap reopen and streams clean backup ZIPs directly to disk on desktop.
- **Safari / Firefox:** full support via folder fallback and direct ZIP import; saved accounts keep your name and edits and prompt you to re-select the ZIP/folder when reopening.
- **HTML vs JSON exports:** HTML exports (`message_*.html`) work out of the box and merge cleanly with JSON, but JSON is faster, smaller, and preserves exact millisecond timestamps, `call_duration`, `original_content_owner`, and `share_text`. **Export clean backup ZIP** always converts and saves everything as clean JSON.
- **Large clean ZIP exports on phones:** mobile browsers build ZIPs in memory, so very large 1–2+ GB video backups are best exported on desktop Chrome.

## Privacy

Reread has no backend, no analytics, no accounts, and no server uploads. All parsing, search, merging, and ZIP generation happen locally in your browser.
