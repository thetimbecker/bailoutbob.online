// These board starts have been loaded and checked against the original guest.
export const starts = Object.freeze(Object.fromEntries(Array.from({ length: 30 }, (_, index) => [
  index + 1, index === 0 ? 'new-game' : 'native-save',
])));
export const startingLives = 4;
export const isLevel = (level) => Number.isInteger(level) && Object.hasOwn(starts, level);
export const isLifeCount = (lives) => Number.isInteger(lives) && lives >= 0 && lives <= startingLives;
const checkpointKey = 'bailoutbob-checkpoint';

function progressKey(part) {
  const key = new URLSearchParams(part.split('=', 1)[0] + '=').keys().next().value;
  return ['v', 'level', 'lives'].includes(key) ? key : null;
}

export function cleanProgressSearch(search) {
  if (!search) return '';
  const parts = search.slice(1).split('&').filter((part) => !progressKey(part));
  return parts.length ? `?${parts.join('&')}` : '';
}

export function readProgress(search) {
  const fallback = { level: 1, lives: startingLives, source: 'new' };
  const invalid = { ...fallback, source: 'invalid' };
  const relevant = new Map();
  for (const part of search.replace(/^\?/, '').split('&')) {
    const equals = part.indexOf('=');
    const key = progressKey(part);
    if (!key) continue;
    const encoded = equals === -1 ? '' : part.slice(equals + 1);
    if (relevant.has(key)) return invalid;
    try {
      relevant.set(key, decodeURIComponent(encoded.replace(/\+/g, ' ')));
    } catch {
      return invalid;
    }
  }
  if (!relevant.size) return fallback;
  const version = relevant.get('v');
  const raw = relevant.get('level') ?? '';
  const level = Number(raw);
  const rawLives = relevant.get('lives');
  if (!/^[1-9][0-9]*$/.test(raw) || !Object.hasOwn(starts, level)) return invalid;
  if (version === '1' && rawLives === undefined) return { source: 'legacy', level, lives: startingLives };
  if (version === '2' && /^[0-4]$/.test(rawLives ?? '')) return { source: 'link', level, lives: Number(rawLives) };
  return invalid;
}

function readCheckpoint(storage, scope) {
  try {
    const item = JSON.parse(storage[scope].getItem(checkpointKey));
    if (Number.isInteger(item?.level) && Object.hasOwn(starts, item.level) && isLifeCount(item.lives)) return item;
  } catch { /* Storage can be unavailable or hold invalid data. */ }
  return null;
}

export function readTabProgress(storage = globalThis) {
  return readCheckpoint(storage, 'sessionStorage');
}

export function resolveProgress(link, storage = globalThis) {
  if (link.source === 'legacy' || link.source === 'link') return link;
  const tab = readTabProgress(storage);
  const saved = (tab?.temporary ? tab : readCheckpoint(storage, 'localStorage')) ?? tab;
  return saved ? { level: saved.level, lives: saved.lives, source: 'resume' } : link;
}

export function requestedStart(link, state, storage = globalThis) {
  if (isLevel(state?.selectedLevel)) return { level: state.selectedLevel, lives: startingLives, source: 'level_select' };
  if (state?.recoverLevelOne === true) return { level: 1, lives: startingLives, source: 'new' };
  return resolveProgress(link, storage);
}

export function rememberProgress({ level, lives }, storage = globalThis) {
  let persistent = false;
  let session = false;
  try {
    storage.localStorage.setItem(checkpointKey, JSON.stringify({ level, lives }));
    persistent = true;
  } catch { /* Keep a tab checkpoint if local storage is blocked or full. */ }
  try {
    storage.sessionStorage.setItem(checkpointKey, JSON.stringify({ level, lives, temporary: !persistent }));
    session = true;
  } catch { /* Keep the progress URL if both stores are unavailable. */ }
  return persistent ? 'local' : session ? 'tab' : 'link';
}

export function levelQuery(level, lives) {
  if (!Object.hasOwn(starts, level)) throw new RangeError('Unverified level');
  if (!isLifeCount(lives)) throw new RangeError('Invalid life count');
  return `?v=2&level=${level}&lives=${lives}`;
}
