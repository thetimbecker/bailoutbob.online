// These board starts have been loaded and checked against the original guest.
export const starts = Object.freeze(Object.fromEntries(Array.from({ length: 30 }, (_, index) => [
  index + 1, index === 0 ? 'new-game' : 'native-save',
])));
export const startingLives = 4;
export const isLifeCount = (lives) => Number.isInteger(lives) && lives >= 0 && lives <= startingLives;

export function readProgress(search) {
  const fallback = { level: 1, lives: startingLives, source: 'new' };
  const invalid = { ...fallback, source: 'invalid' };
  const relevant = new Map();
  for (const part of search.replace(/^\?/, '').split('&')) {
    const equals = part.indexOf('=');
    const name = equals === -1 ? part : part.slice(0, equals);
    const key = new URLSearchParams(name + '=').keys().next().value;
    if (!['v', 'level', 'lives'].includes(key)) continue;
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

export function levelQuery(level, lives) {
  if (!Object.hasOwn(starts, level)) throw new RangeError('Unverified level');
  if (!isLifeCount(lives)) throw new RangeError('Invalid life count');
  return `?v=2&level=${level}&lives=${lives}`;
}
