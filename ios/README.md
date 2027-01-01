# Native iOS capture companion (iOS 27+)

This folder is a native integration scaffold, not a signed or installable iOS app yet.

## Why native capture is required

The web page's JavaScript and ONNX model stop being dependable when Safari is backgrounded. Apple's iOS 27 ScreenCaptureKit sample documents full-display capture that can continue while the app is not frontmost when the app target declares the `screen-capture` background mode and the person explicitly selects the display in Apple's system picker.

## Files

- `ScreenCaptureManager.swift`: presents Apple's full-display picker, starts an SCStream, samples a JPEG frame about once per second, and exposes an `onFrame` callback.
- `Info.plist`: required background mode and screen-capture usage description.

## Still required before background analysis works

1. Create an iOS app target in Xcode 27+ (deployment target iOS 27+), add these files, configure signing and the `screen-capture` background mode.
2. Connect `onFrame` to a native chessboard recognition pipeline. The current Fenshot package is a browser JavaScript + ONNX Runtime Web library; it cannot simply be called from a suspended WKWebView.
3. Integrate the ONNX model with a native runtime (or a secured analysis service) and run Stockfish for every newly recognized, reliable position. Preserve the user's explicitly confirmed side to move; never guess it by toggling.
4. Call `notifyBestMove(_:explanation:)` only after a valid new engine result. Request notification permission before starting the session.
5. Test on a physical iPhone with the actual chess app, backgrounding, lock screen, thermal load, battery use, and interruptions.

The callback currently captures and emits frames only. It does **not** yet recognize chess pieces or run Stockfish in the background. The repository has no Xcode project, signed iOS build, bundled native recognition model, or native UCI engine. This environment cannot compile/sign an iOS app or validate ScreenCaptureKit on a physical iPhone. Do not treat background analysis as implemented.
