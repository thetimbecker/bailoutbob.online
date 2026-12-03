# Bail Out Bob game analytics

The browser batches level starts and movement attempts by level and control. The Cloudflare Worker sends these counts to the `bail_out_bob_game_events` Workers Analytics Engine dataset. The existing Web Analytics beacon covers site traffic separately. The game event payload has no player ID, IP address, raw key, full URL, or coordinates. Analytics are best effort and count events, so this dataset cannot report distinct players. A browser with JavaScript, network requests, or storage restricted can produce incomplete data.

- `level` records a confirmed playable start. `blob1` identifies a fresh game, sharing link (`legacy` or `link`), fallback from an invalid link, natural advancement, or native start or restore.
- `input` counts attempts using a numeric keypad, the on-screen D-pad, or a board tile. Attempts include unsuccessful movement. Add future controls at the point the player accepts them, and update `inputMethods` in the Worker with the new category.
- `progress_signal` records invalid links and increases relative to the last confirmed checkpoint in the same browser tab. A higher level or life count can come from a legitimate link. A new tab usually has no prior checkpoint. These signals cannot establish whether a player cheated.

Query the dataset through the [Workers Analytics Engine SQL API](https://developers.cloudflare.com/analytics/analytics-engine/sql-api/). `double1` is the level, with `0` reserved for invalid links where the level cannot be trusted. `double2` is the number of events in the batch row. This query produces level, input and link-signal distributions with a source or control breakdown.

```sql
SELECT index1 AS event, double1 AS level, blob1 AS detail,
       SUM(_sample_interval * double2) AS events
FROM bail_out_bob_game_events
WHERE timestamp >= NOW() - INTERVAL '7' DAY
GROUP BY index1, double1, blob1
ORDER BY event, level, events DESC
```

The Worker source is `player/game-analytics-worker.mjs`. It gets `ASSETS` and `GAME_EVENTS` bindings. The current local static server still serves the host-neutral build without the analytics endpoint.
