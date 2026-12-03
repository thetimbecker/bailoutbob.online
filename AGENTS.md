# Bail Out Bob project instructions

## Hosting costs

- Keep hosting costs low and predictable. Prefer serving the game as static assets and using services included in the existing plan.
- Before deploying a change that can affect billing, verify the actual plan and current provider pricing. Identify what is metered and estimate the cost at normal traffic and during a plausible spike. Check whether anonymous requests can trigger per-request compute, analytics, storage, third-party calls, or other billable work.
- Prefer enforceable limits for public endpoints that can incur charges. Verify what happens when a limit is reached. Treat usage alerts as notifications and check their coverage separately from any spending cap.
- Get Tim’s approval before enabling paid services, upgrading a plan, introducing a new usage-based charge, or deploying a change whose extra costs cannot be reasonably bounded. Include the expected cost, the spike exposure, and the available controls in the approval request. Keep routine work within the existing plan moving when the cost check passes.
