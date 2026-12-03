# Bail Out Bob implementation notes

## Discoveries from the local files

- `Play Bail Out Bob with Sounds.cmd` changes directory to `bailobob-aol` and uses `otvdm.exe` to open `BAILOBOB.EXE`. `Play Bail Out Bob.cmd` targets the separate `bailobob` directory. The brief reports that the AOL title opens in WineVDM. Use the sound launcher for the local reference run.
- Inspection of the AOL help file confirms numeric keypad movement with either NumLock setting, mouse clicks on orthogonally adjacent squares, four initial lives, a Give Up action that costs one life and restarts the board, and an exit that advances the board. The original Options menu describes a default beep mode, Sound Effects, and Comedic Sounds.
- The Help and executable strings show native `.BGM` Save Game and Load Game support. The Help uses `LEVEL7` as an example filename. The save format, actual supported board count, command-line restore support, and game startup behavior still need runtime evidence.
- The executable contains `sndPlaySound` and WAV-name pairs including `ZEXIT.WAV-ZNYUK.WAV`. File names and executable strings supply an initial audio test hypothesis. Verify actual playback for the chosen event and modes.

## Implementation log

2026-12-02. Planning inventory and static inspection complete. Record dated commands, package versions, configuration, runtime findings, failed hypotheses, and lessons here as implementation proceeds. Put non-sensitive runtime results and artifact references in Evidence.

2026-12-02. Byte inspection of the recovered `BOARDS.BOB` found thirty 464-byte records. Reading little-endian 16-bit words at each record offset found `4` at byte 0 and the sequential board ID from 1 through 30 at byte 2. The likely spawn index at byte 4 is 107 for boards 1 and 2. Using one original record as a candidate canonical `.BGM` becomes viable only after comparing it against native save output and confirming that the guest loads it at the correct board, spawn and lives.

2026-12-02. In the original executable under Boxedwine, the browser emulator's `FS.read` sees a 464-byte read from `/root/files/BOARDS.BOB` at offset 0 before the game displays level 1. Earlier metadata reads from the same file differ in length. The guest File menu shows F2 for Save Game and F3 for Restore Game. Both findings came from the [first playable build](handoffs/2026-12-02-first-playable-build.md).
