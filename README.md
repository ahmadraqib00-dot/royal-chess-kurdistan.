# Royal Chess Kurdistan

A Kurdish RTL chess prototype for GitHub Pages.

## Publish with GitHub Pages
1. Upload every file in this folder to the **root** of your repository.
2. Open repository **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Choose branch `main` and folder `/(root)`, then Save.
5. Wait for GitHub Pages to publish, then open the Pages URL shown there.

## Current features
- Kurdish RTL home screen and responsive dark/gold theme.
- Legal chess moves using chess.js.
- Local two-player mode and a simple heuristic computer opponent.
- Move list, undo, board flip, basic PWA manifest/service worker.

## Current limitations
- This is a polished 2D chess prototype with visual depth effects, not full 3D chess models.
- The chess.js library is loaded from a CDN, so an internet connection is needed to start the game.
- The computer opponent is basic, not Stockfish-level.
- Online multiplayer needs a server/realtime backend; GitHub Pages alone is static hosting.
