# Bail Out Bob verification evidence

## Planning inventory checked on December 2, 2026

The AOL directory has the original executable, Help, board data, three VB dependencies and all 19 WAVs. The local README identifies this release as 1.0. Source hashes were read directly from the workspace.

| File | SHA-256 |
| --- | --- |
| `bailobob-aol/BAILOBOB.EXE` | `A5EAB8227BBE3E55B5B683367D886EFB444210FB866C73E5DD3F846B87F05A4A` |
| `bailobob-aol/BOARDS.BOB` | `C816537855E7A80633F68F2F000BDD1E1C113B936777B6BDF6F13BBEF8F8CCA0` |

## Runtime verification to record

| Check | State |
| --- | --- |
| Native launch under WineVDM | Reported in the brief. A fresh baseline run is pending. |
| Browser guest boot, mouse, keypad, life loss and level exit | Pending implementation. |
| Native `.BGM` restore at a verified level start | Pending implementation. |
| URL units, live transition, reload and fresh-context copied-link restore | Pending implementation. |
| Waveform evidence and physical playback for both WAV modes | Pending implementation. |
| Approved preview, user test, deployed smoke and rollback readiness | Pending implementation and release approval. |

For each run, record date, test method and command or exact input route, runtime and bundle versions, fixture hash, browser and device profile, starting state, expected and observed outcome, status and artifact paths. Record audio event timestamps and results by mode. Keep production credentials and personal data out of logs.

## Local browser verification on December 2, 2026

- The [first playable build](handoffs/2026-12-02-first-playable-build.md) shows the recovered AOL 1.0 guest in Edge. All 26 inputs and the matching ZIP entries were independently compared with the [recovered checksums](handoffs/2026-12-02-aol-1.0-original.sha256).
- The [dedicated verification](handoffs/2026-12-02-gameplay-audio-testing-findings.md) confirmed native browser mouse and keypad movement, Give Up, a real Level 1 exit, canonical address updates, and reload and copied Level 2 links in fresh Edge contexts. The measured browser signal matched `ZEXPL.WAV` and `ZVIOL.WAV` at the same wall explosion in the two WAV modes. The browser gain reached silence when muted and audible-signal levels after unmute. Physical playback and the WineVDM comparison remain unverified.
- The [native-restore sweep](evidence/browser-board-starts.json) verified the source record and original sprite position for Levels 1–19. A [fresh direct Level 20 link](evidence/browser-fresh-level20.png) also showed the confirmed level and four lives, with part of Bob drawn behind the bomb at source square 7. A warm restore attempt at Level 21 stalled before the resumed sweep.
- A resumed run of the native-restore sweep started at Level 21 in a clean guest. It confirmed Levels 21–30 at their original spawn and four lives. The browser link manifest now includes all 30 original levels.

## Mobile layout and input on December 2, 2026

- `node hosting/evidence/verify-mobile-player.cjs android 1` used desktop Edge with Playwright's Pixel 7 profile. Browser-generated touch moved Bob to the adjacent tile, opened the original Options menu, and moved Bob again after switching to landscape. The original window fit with no document overflow. The test measured an output peak of 0.458 after the native Give Up action with Web Audio running. [Portrait movement](evidence/player-android-1-move.png) · [Landscape movement](evidence/player-android-1-landscape.png).
- `node hosting/evidence/verify-mobile-player.cjs iphone 2` used Playwright WebKit 26.5 on Windows with iPhone 13 metrics. The fresh Level 2 address loaded at the correct spawn. The same touch, Options and rotation assertions passed. This WebKit installation did not expose an `AudioContext`. SDL's silent fallback kept the game playable and the page showed a sound availability message. These are browser emulation results. [Fresh Level 2](evidence/player-iphone-2-initial.png) · [Landscape movement](evidence/player-iphone-2-landscape.png).
- The same harness passed real mouse and keypad input in desktop Edge after the layout change. A separate fresh context confirmed [Level 30](evidence/player-desktop-30-initial.png), Bob at his starting square and four lives. URL units passed for all 30 levels with `node --test player/progress.test.mjs`.
