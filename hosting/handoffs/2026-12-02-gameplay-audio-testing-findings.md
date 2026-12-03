# Gameplay and audio verification findings

December 2, 2026. This record describes a loopback baseline. The implementation chat was updating the player separately.

## Native WineVDM reference

**Blocked at window selection.** From the workspace root, the managed PowerShell ran `& '.\Play Bail Out Bob with Sounds.cmd'`. It printed `version: 2446` and `winevdm: can't exec '': file not found`. Running the same WineVDM executable with an absolute game path from `bailobob-aol` returned the same error. The approved interactive invocation of the original launcher printed `version: 2446` and remained running. The Windows desktop inventory returned the Bail Out Bob File Explorer window but no positively identified native game window. The running WineVDM process had a zero main-window handle when queried. The Windows automation helper also stalled on the first two attempts before the alternate inventory became available. A later desktop inventory displayed the specific WineVDM executable as running with an empty window list. No native input, screenshots, save, audio or NumLock result was recorded.

## Candidate and fixtures

The existing loopback server at `http://127.0.0.1:8765/` returned HTTP 200. The probe used the served build to avoid rebuilding over the implementation chat. The documented fresh-start commands are `node player/build.cjs` and `node player/serve.cjs`. The test host reported Windows NT 10.0.22631, Node v24.22.3 and installed Edge 158.0.4370.45 and Chrome 158.0.8127.107.

| Input | SHA-256 |
| --- | --- |
| AOL 1.0 executable | `a5eab8227bbe3e55b5b683367d886efb444210fb866c73e5dd3f846b87f05a4a` |
| Original board data | `c816537855e7a80633f68f2f000bdd1e1c113b936777b6bdf6f13bbef8f8cca0` |
| WineVDM 0.9.0 executable | `dcd73d3eace703b237aaf33d52bb3be8075b0df7e6393712cf30319c75b3dc38` |
| Boxedwine WebAssembly | `9151c1b4c9a7867feec456418b3a7a63005ed0fa5fd60746af2d55557e5fa4c2` |
| Wine 3.1 guest archive | `9b35aeb8b81056916c6120ec4b38567d548d26b32e10aae1be1bf9603db341ad` |
| Served progress module | `cc58f70108e585e4b8a8cf9b3ff05afa66bd8dee35beaa4929d0165819c96fe5` |
| Served player script | `2c2f9e916f8e8f9dc5a511c3f75e899845bf551065572cda9a5ad691fe79fddf` |
| Served AOL bundle | `effb9930d52d3c4b5b67dd1298e2b3f582ad54b47f5f5cd0404b0b71a2929e34` |
| Provisional Sound Effects exit clip, `ZEXIT.WAV` | `47702f7c06812c1416ffc699fc59f5e01e91a5cb85b2d6f7a38ead87cf7c8f79` |
| Provisional Comedic Sounds exit clip, `ZNYUK.WAV` | `57f1241cd0869097ec7395c2ec76a0a238a3782d61f0b50165ae041e0c1d10fb` |

## URL unit verification

**Pass, 21 assertions.** Ran `node hosting/evidence/2026-12-02-qa-browser.mjs` against the served module. Covered default, unrelated keys, percent-decoded valid parameters, duplicates including a percent-encoded key, malformed encoding, unsupported version and level, signs and whitespace, leading zeros, decimal, zero, unsafe integer, canonical serialization and round trips. The public manifest at this baseline contained only level 1, represented by the original new-game entry. The native board data contains 30 records, so the manifest at this revision cannot verify links to levels 2–30.

## Browser baseline gameplay and links

The independent probe uses real Chromium mouse and keyboard dispatch through DevTools in disposable headless Windows browser contexts at 1280×720, device scale factor 1. It does not use page-dispatched input events for gameplay. Run `node hosting/evidence/2026-12-02-qa-browser.mjs http://127.0.0.1:8921 edge` or substitute `http://127.0.0.1:8922 chrome`. The loopback-only DevTools instances use `--headless=new`, `--remote-debugging-address=127.0.0.1`, `--remote-debugging-port=8921` or `8922`, `--user-data-dir` with a new temporary directory, `--no-first-run`, and `--disable-background-networking`.

| Baseline check | Result | Evidence |
| --- | --- | --- |
| Fresh level 1 (only manifest entry), two browsers | **Pass.** Edge and Chrome had original level 1, lives 4 and Bob at column 3, row 8 at the 33-second sample. The blue switch, left-pointing gate, bomb and ring exit identify this board. | [Edge](../evidence/qa-edge-level-1-initial.png), [Chrome](../evidence/qa-chrome-level-1-initial.png) |
| Keypad movement, mouse movement and Give Up | **Pass in Chrome.** On level 1 press keypad 6 to reach column 4, then click the adjacent original tile at viewport coordinates approximately (454, 518) to return to column 3. An alternate keypad-6 event with `key=ArrowRight`, virtual key 39 and the keypad flag moved back to column 4. Pressing G returned Bob to column 3 and reduced lives from 4 to 3. These input forms model NumLock on and off. Physical NumLock was unobserved. | [Keypad on](../evidence/qa-chrome-level-1-keypad-6.png), [mouse](../evidence/qa-chrome-level-1-mouse-adjacent.png), [keypad off form](../evidence/qa-chrome-level-1-keypad-6-numlock-off-form.png), [Give Up](../evidence/qa-chrome-level-1-give-up.png) |
| Reload | **Pass in Edge for the level 1 start.** Reload and Play restored column 3, row 8 and lives 4. | [Reload](../evidence/qa-edge-level-1-reload.png) |
| Invalid/unsupported link | **Partial.** On fresh `/?v=1&level=2`, Edge gave the expected pre-Play notice and started level 1. The address incorrectly retained the unsupported link after the board appeared. | [Invalid-link initial board](../evidence/qa-edge-invalid-level-initial.png), [Edge run log](../evidence/qa-edge-run.jsonl) |
| Copy after confirmed entry | **Fail.** Copy stayed disabled on the playable board in both browsers. Copied-link navigation could not be exercised on the baseline. | [Chrome run log](../evidence/qa-chrome-run.jsonl) |
| Wrapper layout and startup | **Fail.** The startup message remained after the board appeared and the 800×600 guest surface clipped the bottom of the game window. | [Edge initial board](../evidence/qa-edge-level-1-initial.png) |

## Browser audio baseline

The browser probe had zero Web Audio connections before Play in both browsers. This is an observation at the instrumented boundary. The headless setup gave no physical listening result. In the first Edge route attempt the Effects-labelled run yielded no observable audio connection or sample. The Comedic-labelled attempt had positive browser output after Play, but its menu selection and gameplay event lacked positive frame confirmation. The first nonzero post-gain sample was at 34.088 seconds from navigation and the largest measured post-gain RMS was approximately 0.150 at 37.588 seconds. The unclassified signal alone cannot establish an original mode or sound event. These runs leave both WAV-mode acceptance checks open. [Effects trace](../evidence/qa-edge-audio-effects.json), [Comedic trace](../evidence/qa-edge-audio-comedic.json).

## Candidate recheck

The build added level 2 during verification. The recheck served progress module SHA-256 `32939800341a8b05e4303e6a6c57505fd4887f6b2fa5c4aa6da657b9d383fe2d` and player SHA-256 `d3797db8a3abb89f8625fe691866c6f44b2a2fb48b67d7ace825bd64eef99b28`. The AOL bundle hash was unchanged from the baseline. **URL units passed, 23 assertions** for a manifest of levels 1 and 2. The highest published level in this candidate was 2.

The 464-byte level 1 record hashes to `d26d4cb7b9f229b2a41ac2cfec8c373a8b229538b4d0bae4f46c9ad63ff495c7`. The level 2 restore record hashes to `0af1651d8d6535bef811e6725219b23ffc79f033bef339873add50279be205a8`. Both source records have lives 4 and spawn index 107, corresponding to column 3, row 8. These hashes describe slices of the original `BOARDS.BOB`, which the browser stages as native guest saves.

**Pass in Chrome for live level 1 → 2.** Open a fresh `/?level=1&v=1&extra=qa` context and click Play. After board confirmation, the visible startup notice clears, the full board fits, and the URL is `/?v=1&level=1`. The Options menu shows Comedic Sounds selected by default. Open Options, press Home, Down, Enter to select Sound Effects and reopen Options to verify its check mark. After closing the menu with Escape, click the tile just right of Bob at approximately (590, 384) in the 1280×720 setup. Continue along row 8 with keypad 6, allowing the switch to rotate the gate and the bomb to remove the wall. The run reached the ring on its 11th keypad event at about 44.152 seconds from navigation. Another keypad event occurred before the page completed the transition, so Bob was one tile to the right of spawn in the after-route frame. Level 2 was positively identified by the level and lives HUD, the vertical brick wall with a hole, the bridge plank beside Bob, and the switch-off indicator. The address changed to `/?v=1&level=2` after the exit animation and board appeared. [Selected Sound Effects](../evidence/qa-chrome-effects-verified-options-selected.png), [exit ring](../evidence/qa-chrome-effects-verified-right-11.png), [level 2](../evidence/qa-chrome-effects-verified-after-route.png), [run log](../evidence/qa-chrome-verified-route.jsonl).

| Candidate link check | Result | Evidence |
| --- | --- | --- |
| Every manifest level, including the highest | **Pass at levels 1 and 2.** Each opened in its own clean Edge context with four lives and Bob at column 3, row 8. Level 2 showed the brick wall, hole and bridge plank. | [Level 1](../evidence/qa-edge-level-1-verified-initial.png), [level 2](../evidence/qa-edge-level-2-verified-initial.png) |
| Reload and clipboard round trip | **Pass in Edge.** The Copy button wrote the canonical link for both levels. An Edge reload on level 2 and a fresh context opened via the exact clipboard URL each restored level 2, original spawn and lives 4. Clipboard permissions were granted only in the disposable test context. | [Reload](../evidence/qa-edge-level-2-verified-reload.png), [copied link](../evidence/qa-edge-copied-level-2-verified-initial.png), [run log](../evidence/qa-edge-verified-run.jsonl) |
| Unsupported link fallback | **Pass in Edge.** Fresh `/?v=1&level=3` displayed a notice, started level 1 at its canonical spawn and lives, kept the explanatory notice and rewrote the address to `/?v=1&level=1` after confirmation. | [Fallback frame](../evidence/qa-edge-invalid-level-verified-initial.png) |

Startup timing varied on this host. Edge briefly exceeded Play readiness in a recheck that overlapped the build update. A separate rerun succeeded. In the verified runs, the first post-Play sample with confirmed board was at about 28 seconds from navigation for level 1 in Edge and 34–40 seconds for level 2. A separate Chrome sample still showed a blank guest surface at 42 seconds and reached the board soon afterward. These observations are readiness samples and include test polling and screenshot preparation.

## Candidate audio measurements

Run `node hosting/evidence/2026-12-02-qa-browser.mjs http://127.0.0.1:8922 chrome route -verified` to collect before/after-gain time-domain samples and screenshots. Run `node hosting/evidence/2026-12-02-qa-audio.mjs <trace-json>` to compare positive 1,024-sample windows against the recovered PCM WAVs using maximum normalized cross-correlation after resampling to 8 kHz. Browser timestamps are elapsed from navigation. Correlations identify captured excerpts and tolerate gain and resampling differences.

**Sound Effects browser output passed.** The wall explosion after the keypad input at 40.448 seconds produced multiple `ZEXPL.WAV` matches up to 1.000 correlation, with downstream RMS up to 0.130 during the event. Level 2 Give Up produced `ZFLING.WAV` excerpts. The same Give Up action with wrapper mute yielded peak upstream RMS 0.493 and downstream RMS 0.000. After unmuting, Give Up produced downstream RMS 0.493 and a `ZFLING.WAV` match of 0.968. The exit itself produced a positive downstream sample without a confident WAV match in the capture. [Effects trace](../evidence/qa-chrome-audio-effects-verified.json), [Effects waveform comparison](../evidence/qa-effects-correlation.jsonl).

**Comedic Sounds browser output passed.** Start from a fresh context, open Options to observe the checked default, then close it with Escape. The command is `node hosting/evidence/2026-12-02-qa-browser.mjs http://127.0.0.1:8922 chrome route -default comedic`. On the same wall explosion at 47.796 seconds, output matched `ZVIOL.WAV` at up to 0.999 with peak downstream RMS 0.441. The level exit at 52.543 seconds matched `ZHAPJOY.WAV` at up to 1.000 and advanced to level 2 with the canonical URL. This observed exit clip supersedes the provisional comedic exit clip guess. Level 2 Give Up measured downstream RMS 0.488 unmuted, 0.000 muted with 0.497 upstream, and 0.677 after unmuting. A prior attempt reselected the already-checked Comedic Sounds option and measured zero across the route. The default-mode replay retained the checked menu state and produced repeatable output. [Selected Comedic Sounds](../evidence/qa-chrome-comedic-default-options-selected.png), [explosion frame](../evidence/qa-chrome-comedic-default-right-7.png), [Comedic trace](../evidence/qa-chrome-audio-comedic-default.json), [Comedic waveform comparison](../evidence/qa-comedic-default-correlation.jsonl).

| Identified recovered clip | SHA-256 |
| --- | --- |
| `ZEXPL.WAV` | `33f7e813ecae11883566651f6216258b5ff650e8f032cc1fdd29511bf1756789` |
| `ZVIOL.WAV` | `4d759e4461e053ce445e5ecedd0915cb732802213ca1d9b06fb8ff3342bd0` |
| `ZHAPJOY.WAV` | `55316cff401055f93b75b269dc4ed35cf9ef0c7cecc451ca1aff1c50f89fc0d3` |
| `ZFLING.WAV` | `69df251bf51229391e529b8d172c7cdf11e9b08e7f3d594a9e8268c8d3d494ef` |

The candidate recorded zero Web Audio connections before Play. Hardware playback and a direct comparison with WineVDM remain open because the browser probe measures its output signal and the native game window was unavailable. Native restart, save, hardware keypad and both native sound modes require an identifiable WineVDM game window. The browser manifest still exposes levels 1 and 2.
