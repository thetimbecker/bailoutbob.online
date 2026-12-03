import { readTabProgress } from './progress.mjs';
const pending = new Map();
let flushTimer;

export function gameEvent(event, level, detail) {
  const key = `${event}/${level}/${detail}`;
  let row = pending.get(key);
  if (!row) pending.set(key, row = { event, level, detail, count: 0 });
  row.count += 1;
  if (pending.size >= 24 || row.count >= 1000) flush();
  else if (!flushTimer) flushTimer = setTimeout(flush, 15_000);
}

function flush() {
  clearTimeout(flushTimer);
  flushTimer = undefined;
  if (!pending.size) return;
  const body = JSON.stringify([...pending.values()]);
  pending.clear();
  void fetch('/_game-events', { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
    headers: { 'Content-Type': 'application/json' }, body }).catch(() => {});
}

document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
window.addEventListener('pagehide', flush);

export function progressSignals(requested) {
  if (requested.source === 'invalid') {
    gameEvent('progress_signal', 0, 'invalid_link');
    return;
  }
  if (!['legacy', 'link'].includes(requested.source)) return;
  const previous = readTabProgress();
  if (!previous) return;
  if (requested.level > previous.level) gameEvent('progress_signal', requested.level, 'higher_level_link');
  if (requested.source === 'link' && requested.level === previous.level && requested.lives > previous.lives) {
    gameEvent('progress_signal', requested.level, 'higher_lives_link');
  }
}
