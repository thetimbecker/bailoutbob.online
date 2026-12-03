# Bail Out Bob browser player

A browser wrapper for the original AOL 1.0 edition of Bail Out Bob. It uses Boxedwine to run the original game with its native controls and audio. Versioned URLs such as `?v=1&level=2` open at the start of a level. The player supports links for all 30 boards.

## Credits and sources

I vibe-coded the browser player with ChatGPT. The original *Bail Out Bob* is by John W. Sawyer.

- **Original game assets.** The executable, boards, help, Visual Basic runtime files, and 19 WAVs came from `Arcade/BAILOBOB.ZIP` inside `AolGames.iso`. The local ISO's SHA-1 matches the archived copy. See the [AOL Shareware Games collection on the Internet Archive](https://archive.org/details/AolSharewareGameskidsOnlySection) and the [game file checksums](hosting/handoffs/2026-12-02-aol-1.0-original.sha256).
- **Emulator assets.** The browser emulator and bundled JavaScript came from the upstream [Boxedwine web build](https://www.boxedwine.org/boxedwine/build/default/). The guest filesystem came from Boxedwine's [`minWine31v6.zip`](https://www.boxedwine.org/boxedwine/fs/minWine31v6.zip).
- **Technical references.** Boxedwine's docs explain how the web shell mounts the game archive and launches its executable. The project notes record how the original `BOARDS.BOB` records and native Restore Game dialog were used to open at the start of a level. See the [Boxedwine web configuration guide](https://www.boxedwine.org/documentation/web-build-configuration/), the [web filesystem guide](https://github.com/danoon2/Boxedwine/blob/master/docs/How-To-Create-FileSystem-For-Web.md), and the [browser build findings](hosting/handoffs/2026-12-02-local-browser-build-findings.md).

## Run locally

1. Install Node.js 24 or later.
2. Place your copy of the 26 original AOL game files in `bailobob-aol/` at the repository root. [The file manifest](hosting/handoffs/2026-12-02-aol-1.0-original.sha256) lists the expected filenames and SHA-256 hashes.
3. Place the six Boxedwine runtime files in `player/vendor/boxedwine/`. [The runtime setup notes](hosting/handoffs/2026-12-02-implementation-orchestration.md) list the files and their upstream locations.
4. From the repository root, run:

   ```sh
   node player/build.cjs
   node player/serve.cjs
   ```

5. Open [the local player](http://127.0.0.1:8765/?v=1&level=1) and click **Play**. Use the numeric keypad or select a square next to Bob.

## Test and explore

Run the URL and progress tests with `node --test player/progress.test.mjs`. Browser QA scripts are in `hosting/evidence/`. [The evidence index](hosting/EVIDENCE.md) summarizes browser testing and references local screenshots and traces.

This is a source backup. The original game files, emulator binaries, and generated build are supplied separately for local testing. Keep copies of the exact runtime and game inputs to reproduce the build.
