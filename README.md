# Chess AI Web

A browser-based chess assistant prototype (PWA-ready) for importing a chessboard image, correcting the position, and requesting engine analysis.

## Current status

This repository contains a web prototype with browser-side 2D chessboard recognition (fenshot + ONNX Runtime Web), manual FEN entry, board editing, and Stockfish analysis. Recognition is integrated but still requires validation on the target iPhone and the exact chess app/piece theme before it should be treated as production-reliable.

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

- The current browser implementation can automatically sample a frame every 2.5 seconds only while the page is active and the browser keeps the display-capture stream alive.
- Browsers may pause or stop capture when the page is backgrounded, the phone is locked, or the user switches apps. A PWA cannot promise continuous cross-app screen capture on iOS.
- Browser-side recognition is integrated with `@scoriiu/fenshot` and ONNX Runtime Web. It detects axis-aligned 2D digital boards/screenshots, classifies all 64 squares, reports confidence, and generates a piece-placement FEN. It is not designed for angled photographs of physical boards or 3D/perspective piece sets. Low-confidence reads are sent to manual board correction rather than trusted automatically.
- For reliable background capture/processing after leaving Safari, a native iOS capture component is still required. On iOS 27+, Apple documents ScreenCaptureKit and its system content-sharing picker; older iOS releases require a compatible ReplayKit broadcast path. This is a separate native capture component, not a replacement for the web UI.


## Chessboard recognition and analysis

- The browser lazily loads the fenshot ONNX model and ONNX Runtime Web from jsDelivr on the first recognition request. Images are processed in the browser; they are not uploaded to this app server.
- Use **Nhận diện bàn cờ** after uploading a screenshot, or start screen sharing. While the page is active, auto-scan checks the shared screen every 2.5 seconds, sends each captured frame through the same FENShot image-recognition pipeline used for uploaded images, and starts Stockfish when a new reliable position is detected.
- The user confirms the side to move once at the start. Thereafter the client uses chess.js to match the newly recognized board against legal one-ply moves from the last trusted FEN, infers the next side to move, and automatically re-runs Stockfish. If no unique legal transition matches (for example, multiple moves were missed, castling rights were unavailable, or recognition was unstable), it pauses and asks for side-to-move confirmation rather than guessing.
- A new **Tự động đọc kết quả** option controls Vietnamese speech after each completed live analysis. The **Đọc kết quả** button can replay the latest best move and evaluation on demand. Speech playback may be restricted by iOS when the page is backgrounded or the device is locked; the button is the reliable user-initiated playback path.
- The recognizer is intended for flat 2D digital chessboards and screenshots. It does not reliably support angled photographs of physical boards or 3D/perspective piece sets. Review low-confidence positions manually.
- The recognizer cannot know whose turn it is from every screenshot. Select the side to move manually before relying on engine output. The app does not guess the side to move by toggling it between screenshots. The app does not infer castling rights from a still image; recognized positions use no castling rights by default. Set full FEN metadata manually when castling or en-passant history matters. The user must explicitly confirm the side to move before analysis starts. That confirmation does not automatically determine later turns; update the selected side when the game changes turn.
- Continuous screen capture remains subject to iOS foreground/background restrictions. Switching away from Safari may pause or suspend scanning.


## Validation notes

- The recognizer module is checked at runtime for the documented exports (`createRecognizer`, `resolveOrientation`, and `placementToFen`) before use. This prevents a missing/incompatible package export from being silently treated as a successful recognition.
- A changed screenshot does not automatically flip the side to move. The player must select White or Black in the side-to-move control; screenshot changes can be caused by animation, board flipping, or recognition noise.
- Repository changes alone do not prove that the external ONNX model, Stockfish CDN worker, or screen capture works on a particular iPhone. Validate on the target device and chess app before relying on live suggestions.


## Automatic analysis and notifications

- With screen sharing active and the automatic scan toggle enabled, the page samples the shared display every 2.5 seconds while the Chess AI page is visible. A newly recognized, reliable board position is queued for Stockfish analysis.
- New Stockfish best-move results can trigger a service-worker notification after the user grants notification permission. On iOS, web notifications generally require the site to be installed as a Home Screen web app and notification permission to be granted.
- This web implementation does not capture or analyze frames while Safari is backgrounded or suspended. A native iOS companion is required for full-display background capture. Apple documents ScreenCaptureKit full-display capture on iOS 27+, with the `screen-capture` background mode; native notification delivery can then use UserNotifications. The repository currently has no signed iOS app target, capture entitlement, native frame recognizer, or native Stockfish integration, so background analysis is not yet delivered by this commit.


## Native background-analysis status

The iOS folder is still an integration scaffold, not a working companion app. It captures frames through ScreenCaptureKit but has no native chessboard classifier, FEN transition resolver, Stockfish engine, Xcode project, signed build, or physical-device test. The web client cannot process captured frames after Safari JavaScript is suspended. Background analysis and spoken results while the phone is locked are therefore not yet available; do not rely on the capture-only scaffold as a complete feature.
