# Chess AI Web

A browser-based chess assistant prototype (PWA-ready) for importing a chessboard image, correcting the position, and requesting engine analysis.

## Current status

This repository contains an early web prototype. Image recognition is an integration point and is not represented as production-validated until a compatible model is installed and tested on target devices. The app includes manual FEN entry and board editing as a reliable fallback.

## Run locally

Open `index.html` in a modern browser, or deploy this repository as a static site on Vercel. No server secrets are required.

## Deploy on Vercel

Import `lle27827-web/Gamme` in Vercel. Framework preset: **Other**. Build command: leave empty. Output directory: `.`.

## Important limitations

- iOS Safari does not guarantee continuous capture of another app's screen. Use an uploaded screenshot/image where screen capture is unavailable.
- A still image cannot reliably reveal castling rights or en-passant history. Confirm these before treating analysis as exact.
- Engine analysis runs in the browser and may be slower on mobile devices.
