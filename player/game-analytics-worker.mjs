const levelSources = new Set(['new', 'legacy', 'link', 'invalid', 'resume', 'level_select', 'advanced', 'native_start', 'native_restore']);
const progressSignals = new Set(['invalid_link', 'higher_lives_link', 'higher_level_link']);
const inputMethods = new Set(['board', 'dpad', 'keyboard']);
const sizeLimit = 4096;

function validRow(row) {
  if (!row || !Number.isInteger(row.level) || !Number.isInteger(row.count)
    || row.count < 1 || row.count > 1000 || typeof row.detail !== 'string') return false;
  if (row.event === 'progress_signal' && row.detail === 'invalid_link') return row.level === 0;
  if (row.level < 1 || row.level > 30) return false;
  if (row.event === 'level') return levelSources.has(row.detail);
  if (row.event === 'progress_signal') return progressSignals.has(row.detail);
  return row.event === 'input' && inputMethods.has(row.detail);
}

async function readBatch(request) {
  if (Number(request.headers.get('Content-Length')) > sizeLimit || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let body = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > sizeLimit) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
    const rows = JSON.parse(body + decoder.decode());
    return Array.isArray(rows) && rows.length >= 1 && rows.length <= 24 && rows.every(validRow) ? rows : null;
  } catch { return null; }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/_game-events') return env.ASSETS.fetch(request);
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    if (request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 });
    if (request.headers.get('Content-Type') !== 'application/json') return new Response(null, { status: 415 });
    const rows = await readBatch(request);
    if (!rows) return new Response(null, { status: 400 });
    for (const { event, detail, level, count } of rows) {
      env.GAME_EVENTS.writeDataPoint({ indexes: [event], blobs: [detail], doubles: [level, count] });
    }
    return new Response(null, { status: 204 });
  },
};
