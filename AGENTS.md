# Bail Out Bob project instructions

## Core game regression checks

Before shipping a player change, run `node --test player/progress.test.mjs` and `node player/build.cjs`. Then use the game as a player in an ordinary browser. Run this short smoke pass on the changed build:

- Open the game and wait for a playable board. Verify keyboard movement and clicking a square next to Bob. On a touch layout, verify a board tap and the D-pad.
- Trigger a real life loss and check the level and life count. Reload and confirm the expected progress is restored. When touching startup, saves, or progress, also close and reopen the game, test a named save and restore, and verify the final loss and restart.
- Verify that the original game sound plays after interaction. When touching audio, check both original WAV modes. When touching controls or menus, check that the native menus still work, the title-bar controls cannot close or resize the game, and the site remains playable afterward.
- After deploying, open the live build and repeat the startup check and the specific behavior changed. Record the build, what passed, and any check you could not perform. Fix failures affecting core gameplay before calling the change ready.

Keep these checks agent-run. Use small dependency-free Node tests for deterministic logic where useful. Use normal browser controls for interactive checks, with no Playwright or similar test harness for this workflow.

## Hosting costs

- Keep hosting costs low and predictable. Prefer serving the game as static assets and using services included in the existing plan.
- Before deploying a change that can affect billing, verify the actual plan and current provider pricing. Identify what is metered and estimate the cost at normal traffic and during a plausible spike. Check whether anonymous requests can trigger per-request compute, analytics, storage, third-party calls, or other billable work.
- Prefer enforceable limits for public endpoints that can incur charges. Verify what happens when a limit is reached. Treat usage alerts as notifications and check their coverage separately from any spending cap.
- Get Tim’s approval before enabling paid services, upgrading a plan, introducing a new usage-based charge, or deploying a change whose extra costs cannot be reasonably bounded. Include the expected cost, the spike exposure, and the available controls in the approval request. Keep routine work within the existing plan moving when the cost check passes.
