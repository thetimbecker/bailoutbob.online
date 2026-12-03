# Bail Out Bob browser player

A browser wrapper for the original AOL 1.0 edition of Bail Out Bob. It uses Boxedwine to run the original game with its native controls and audio. Versioned URLs such as `?v=1&level=2` open at the start of a level. The player supports links for all 30 boards.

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
