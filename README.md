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


## Screen monitoring and background operation

- The current browser implementation can automatically sample a frame every 1.5 seconds only while the page is active and the browser keeps the display-capture stream alive.
- Browsers may pause or stop capture when the page is backgrounded, the phone is locked, or the user switches apps. A PWA cannot promise continuous cross-app screen capture on iOS.
- Automatic frame sampling is **not chessboard recognition**. This repository still has no validated model to locate a chessboard, classify pieces, track moves, or generate a trusted FEN from video.
- Genuine iPhone background screen broadcasting requires a native iOS host app plus a ReplayKit Broadcast Upload Extension, user-started system broadcast, an authenticated frame transport/backend, and a receiver integrated with this web app. Those native targets and backend are not present yet; do not display a “running in background” success state until they are built, signed, installed, and tested on a real iPhone.
