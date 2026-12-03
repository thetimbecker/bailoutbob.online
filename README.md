# Bail Out Bob browser player

**[Play Bail Out Bob at bailoutbob.online](https://bailoutbob.online/)**

![Bail Out Bob running in a browser, with the original game window and Credits.txt shortcut](screenshot.png)

A browser wrapper for the original AOL 1.0 edition of Bail Out Bob. It uses Boxedwine to run the original game with its native controls and audio.

## Credits and sources

I vibe-coded the browser player with ChatGPT. The original *Bail Out Bob* is by John W. Sawyer.

- **Original game assets.** The executable, boards, help, Visual Basic runtime files, and 19 WAVs came from `Arcade/BAILOBOB.ZIP` inside `AolGames.iso`. The local ISO's SHA-1 matches the archived copy. See the [AOL Shareware Games collection on the Internet Archive](https://archive.org/details/AolSharewareGameskidsOnlySection) and the [game file checksums](hosting/handoffs/2026-12-02-aol-1.0-original.sha256).
- **Emulator assets.** The browser emulator and bundled JavaScript came from the upstream [Boxedwine web build](https://www.boxedwine.org/boxedwine/build/default/). The guest filesystem came from Boxedwine's [`minWine31v6.zip`](https://www.boxedwine.org/boxedwine/fs/minWine31v6.zip).
- **Technical references.** Boxedwine's docs explain how the web shell mounts the game archive and launches its executable. See the [Boxedwine web configuration guide](https://www.boxedwine.org/documentation/web-build-configuration/), the [web filesystem guide](https://github.com/danoon2/Boxedwine/blob/master/docs/How-To-Create-FileSystem-For-Web.md), and the [browser build findings](hosting/handoffs/2026-12-02-local-browser-build-findings.md).

## Restore the local build

1. Install Node.js. Run `node --test player/progress.test.mjs` to check the progress logic.
2. Restore the original AOL game files into `bailobob-aol/` alongside `player/`. The original local archive was `Arcade/BAILOBOB.ZIP`. The [AOL file manifest](hosting/handoffs/2026-12-02-aol-1.0-original.sha256) records the expected file hashes, and `player/build.cjs` lists the required files.
3. Restore the Boxedwine files into `player/vendor/boxedwine/`. The [implementation handoff](hosting/handoffs/2026-12-02-implementation-orchestration.md) records the filenames and upstream locations. Keep a separate copy of the original game and staged runtime files if you need to reproduce this exact build.
4. Run `node player/build.cjs` to regenerate `player/dist/`, then `node player/serve.cjs` to start the local server.
5. Open [the local player](http://127.0.0.1:8765/). The game starts automatically. Use the numeric keypad or select a square next to Bob.

## Testing and project notes

Browser QA scripts are in `hosting/evidence/`. The [evidence index](hosting/EVIDENCE.md) summarizes browser testing and references locally generated screenshots and traces. The [hosting checkpoint](hosting/CHECKPOINT.md) tracks local project status.
