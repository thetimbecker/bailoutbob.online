# Local Bail Out Bob browser build findings

December 2, 2026. The recovered AOL 1.0 game is playable over loopback. The player currently exposes verified starts for levels 1–20.

## Launch from the project root

```powershell
node player/build.cjs
node player/serve.cjs
```

Open [level 1](http://127.0.0.1:8765/?v=1&level=1) in desktop Edge or Chrome and click **Play**. A cold run can take about 45 seconds. The same server also serves [the bare route](http://127.0.0.1:8765/) and [level 20](http://127.0.0.1:8765/?v=1&level=20). The existing server returned HTTP 200 for the canonical level 1 route at this checkpoint. The [first-playable handoff](2026-12-02-first-playable-build.md) documents the initial launch and input.

## Packaging and guest lifecycle

- The build reads the 26 recovered files, including the original executable, boards, help, distribution README, all three VB dependencies and all 19 WAVs. It packages byte-for-byte copies at the root of the application ZIP and records component hashes in `player/dist/build-hashes.json`. The [recovered-file checksum inventory](2026-12-02-aol-1.0-original.sha256) and [independent archive comparison](../EVIDENCE.md) establish source identity. The emulator files and Wine 3.1 archive come from the staged Boxedwine distribution. The output is static and the Node server binds to `127.0.0.1`.
- Play releases Boxedwine startup with fixed emulator arguments. Wine launches `d:/BAILOBOB.EXE` with `D:\` as the guest working directory and draws the original game in the canvas. The initial Wine messages about `wineboot.exe` and OLE did not prevent startup. The game reads fixed-size board records. The wrapper observes read completion and the original board frame before it enables Copy and confirms the URL.
- A level 1 link uses the original new-game path. For later supported levels, the wrapper stages the corresponding 464-byte record from the original `BOARDS.BOB` as `START.BGM` in the guest's in-memory drive before launch, then opens it using the native F3 Restore Game dialog. The stored lives and spawn in the source record give the canonical start. A restore timeout offers a fresh level 1 launch. The original directory receives no fixture writes.
- Play reserves the audio context. Guest setup selects Comedic Sounds through the original Options menu. The same menu offers Sound Effects. The wrapper controls a browser output gain for mute.

## Verification

- Run `node --test player/progress.test.mjs` for URL parsing, validation and serialization. See the [checkpoint](../CHECKPOINT.md) for the passing unit check and the [browser report](2026-12-02-gameplay-audio-testing-findings.md) for automated browser evidence. Edge and Chrome showed the original board and HUD. Tests confirmed keypad and adjacent mouse movement, Give Up, a live level 1 → 2 transition, canonical URL updates, and a copied level 2 link that restored four lives and the original spawn in a fresh context. The runs exercised both keypad event forms. Physical NumLock remains unverified.
- Browser output matched the original `ZEXPL.WAV` and `ZVIOL.WAV` at the same wall explosion in Sound Effects and Comedic Sounds respectively. The tests measured zero signal after the browser gain while muted and measured output after unmuting. Speaker playback and WineVDM audio comparison remain unverified.
- [The guest restore sweep](../evidence/browser-board-starts.json) confirmed levels 1–19. [A separate fresh level 20 URL](../evidence/browser-fresh-level20.png) confirmed its board, four lives, spawn partly obscured by the bomb, and enabled Copy. The source data contains 30 boards. The warm restore probe stalled at 21, so 21–30 remain outside the manifest. Broad gameplay at later levels, explicit new game from a later level, and progress after game over or victory still need coverage.
- The managed Windows launcher printed `winevdm: can't exec '': file not found`. The absolute-path retry returned the same error. An interactive invocation stayed running, but window inventory could not identify the game window. The independent browser evidence covers the guest in Boxedwine. Re-run `& '.\Play Bail Out Bob with Sounds.cmd'` from an interactive Windows session and proceed with the [golden-reference checks](2026-12-02-gameplay-audio-testing.md) once a native game window is visible.

## Resume

At this checkpoint the shared windows were 74% five-hour and 12% weekly. Their Central reset times were December 2 at 5:54:34 p.m. CST and December 9 at 12:54:34 p.m. CST. The local server was serving the current build. The next sweep command is `node hosting/evidence/verify-board-starts.cjs` with the module paths and `BOB_PROBE_FROM=21` documented in the [resume checkpoint](../CHECKPOINT.md). If the warm restore stalls again, use a fresh browser context for each fixture. The orchestration chat has scheduled the reset wake-up. This checkpoint covers loopback work only.
