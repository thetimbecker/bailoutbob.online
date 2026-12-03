// These board starts have been loaded and checked against the original guest.
export const starts = Object.freeze(Object.fromEntries(Array.from({ length: 30 }, (_, index) => [
  index + 1, index === 0 ? 'new-game' : 'native-save',
])));

export function readProgress(search) {
  const relevant = new Map();
  for (const part of search.replace(/^\?/, '').split('&')) {
    const equals = part.indexOf('=');
    const name = equals === -1 ? part : part.slice(0, equals);
    const key = new URLSearchParams(name + '=').keys().next().value;
    if (key !== 'v' && key !== 'level') continue;
    const encoded = equals === -1 ? '' : part.slice(equals + 1);
    if (relevant.has(key)) return { level: 1, valid: false };
    try {
      relevant.set(key, decodeURIComponent(encoded.replace(/\+/g, ' ')));
    } catch {
      return { level: 1, valid: false };
    }
  }
  if (!relevant.size) return { level: 1, valid: true };
  const raw = relevant.get('level') ?? '';
  const level = Number(raw);
  const valid = relevant.get('v') === '1' && /^[1-9][0-9]*$/.test(raw)
    && Number.isSafeInteger(level) && Object.hasOwn(starts, level);
  return { level: valid ? level : 1, valid };
}

export function levelQuery(level) {
  if (!Object.hasOwn(starts, level)) throw new RangeError('Unverified level');
  return `?v=1&level=${level}`;
}
