# 3D Vinyl Player — Windows Desktop Widget

A tactile, interactive 3D vinyl turntable desktop widget built with **React**, **Vite**, **Electron**, and a **PowerShell / Windows GSMTC media bridge** that syncs live with system-wide media playback (Spotify, local desktop media players, and browser audio).

## Features

- **Universal Windows Media Sync & Album Art:** Reads live track title, artist, album, duration, and playback progress directly from Windows Global System Media Transport Controls (GSMTC)—working across Spotify, local Windows media players (Media Player, VLC, iTunes), and browser playback—with automatic high-res iTunes artwork fallback.
- **Interactive Tonearm & Record Platter:** Drag the tonearm onto the vinyl grooves to start playback or lift it off to pause, plus scrub/seek directly on the progress bar.
- **Frameless Transparent Desktop Widget:** Runs as a borderless, draggable floating turntable on your Windows desktop via Electron.

## Tech Stack

- **Frontend:** React, Vite, CSS 3D Transforms
- **Desktop Shell:** Electron (`electron-widget.cjs`)
- **System Media Bridge:** Node.js (`media-bridge.mjs`) + PowerShell WinRT / Win32 (`media-bridge.ps1`)

## Prerequisites

- **Windows 10 / 11** (required for Windows GSMTC / PowerShell WinRT integration)
- **Node.js** (v18 or newer)
- Any GSMTC-compatible desktop media player (e.g., Spotify, Windows Media Player, VLC) or browser media session

## Installation & Running

1. **Clone the repository:**

   ```bash
   git clone [https://github.com/](https://github.com/)<your-username>/vinyl-player.git
   cd vinyl-player
   ```

2. **Install dependencies:**

   ```bash
   npm install
   ```

3. **Build the frontend and launch the desktop widget:**
   ```bash
   npm run build
   npx electron electron-widget.cjs
   ```

## Development Mode (Browser)

If you want to tweak the UI with Vite hot-reload before rebuilding the Electron widget:

1. Start the local Windows media bridge:
   ```bash
   node media-bridge.mjs
   ```
2. In a second terminal, start the Vite dev server:
   ```bash
   npm run dev
   ```
3. Open `http://127.0.0.1:5173` in your browser. Once satisfied with changes, run `npm run build` to update the Electron widget.
