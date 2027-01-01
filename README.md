# Chess AI Web

A browser-based chess assistant prototype (PWA-ready) for importing a chessboard image, correcting the position, and requesting engine analysis.

## Current status

This repository contains an early web prototype. Image recognition is an integration point and is not represented as production-validated until a compatible model is installed and tested on target devices. The app includes manual FEN entry and board editing as a reliable fallback.

## Run locally

Open `index.html` in a modern browser, or deploy this repository as a static site on Vercel. No server secrets are required.

## Deploy on Vercel

Import `lle27827-web/Gamme` in Vercel. Framework preset: **Other**. Build command: leave empty. Output directory: `.`.

## Important limitations

- Safari on iOS 27+ supports the browser Screen Capture API (`getDisplayMedia`) on supported devices. Open the HTTPS site in up-to-date Safari, press Share Screen, and approve the iOS system picker. If the installed Home Screen PWA does not expose the API, test the same site in Safari first.
- A web page can sample frames while it remains active. iOS may throttle or suspend page JavaScript after Safari is backgrounded or the phone is locked; web-only continuous background analysis is not guaranteed.
- A still image cannot reliably reveal castling rights or en-passant history. Confirm these before treating analysis as exact.
- Engine analysis runs in the browser and may be slower on mobile devices.


## Screen monitoring and background operation

- The current browser implementation can automatically sample a frame every 1.5 seconds only while the page is active and the browser keeps the display-capture stream alive.
- Browsers may pause or stop capture when the page is backgrounded, the phone is locked, or the user switches apps. A PWA cannot promise continuous cross-app screen capture on iOS.
- Automatic frame sampling is **not chessboard recognition**. This repository still has no validated model to locate a chessboard, classify pieces, track moves, or generate a trusted FEN from video.
- For reliable background capture/processing after leaving Safari, a native iOS capture component is still required. On iOS 27+, Apple documents ScreenCaptureKit and its system content-sharing picker; older iOS releases require a compatible ReplayKit broadcast path. This is a separate native capture component, not a replacement for the web UI.
