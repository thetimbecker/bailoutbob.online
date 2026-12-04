import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanProgressSearch, levelQuery, readProgress, rememberProgress, requestedStart, resolveProgress, starts } from './progress.mjs';

test('missing progress starts at level 1 and ignores unrelated keys', () => {
  for (const query of ['', '?', '?theme=dark&theme=plain', '?note=%ZZ']) {
    assert.deepEqual(readProgress(query), { source: 'new', level: 1, lives: 4 });
  }
});

test('verified starts round trip with the canonical key order', () => {
  for (const level of Object.keys(starts).map(Number)) {
    assert.deepEqual(readProgress(`?level=${level}&note=play&v=1`), { source: 'legacy', level, lives: 4 });
    for (let lives = 0; lives <= 4; lives += 1) {
      assert.equal(levelQuery(level, lives), `?v=2&level=${level}&lives=${lives}`);
      assert.deepEqual(readProgress(levelQuery(level, lives)), { source: 'link', level, lives });
    }
  }
  assert.deepEqual(readProgress('?%76=%31&%6Cevel=%31'), { source: 'legacy', level: 1, lives: 4 });
});

test('rejects ambiguous, malformed, out-of-range and unsupported progress', () => {
  const invalid = [
    '?v=1', '?level=1', '?v=&level=1', '?v=2&level=1', '?v=01&level=1',
    '?v=1&v=1&level=1', '?v=1&level=1&%6Cevel=1', '?v=1&level', '?v=1&level=%',
    '?v=%ff&level=1', '?v=1&level=%E2%82', '?v=1&level=0', '?v=1&level=01',
    '?v=1&level=+1', '?v=1&level=%2B1', '?v=1&level=-1', '?v=1&level=1.0',
    '?v=1&level=1%20', '?v=1&level=１', '?v=1&level=9007199254740993', '?v=1&level=31',
    '?v=1&level=1&lives=3', '?v=2&level=1&lives=5', '?v=2&level=1&lives=-1',
    '?v=2&level=1&lives=03', '?v=2&level=1&lives=3&%6cives=3', '?v=2&level=1&lives=%ff',
  ];
  for (const query of invalid) assert.deepEqual(readProgress(query), { source: 'invalid', level: 1, lives: 4 }, query);
  assert.throws(() => levelQuery(31, 4), RangeError);
  assert.throws(() => levelQuery(1, 5), RangeError);
});

function memoryStore() {
  const entries = new Map();
  return { getItem: (key) => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value) };
}

test('a chosen level starts with four lives and takes priority over a saved game or a legacy link', () => {
  const storage = { localStorage: memoryStore(), sessionStorage: memoryStore() };
  rememberProgress({ level: 5, lives: 1 }, storage);
  const oldLink = readProgress('?v=2&level=4&lives=0');
  assert.deepEqual(requestedStart(oldLink, { selectedLevel: 30 }, storage), { source: 'level_select', level: 30, lives: 4 });
  assert.deepEqual(requestedStart(oldLink, { selectedLevel: 31 }, storage), oldLink);
  assert.deepEqual(requestedStart(readProgress(''), { selectedLevel: '30' }, storage), { source: 'resume', level: 5, lives: 1 });
  assert.deepEqual(requestedStart(oldLink, { recoverLevelOne: true }, storage), { source: 'new', level: 1, lives: 4 });
});

test('local progress survives a fresh tab and an old link can override it', () => {
  const localStorage = memoryStore();
  assert.equal(rememberProgress({ level: 3, lives: 2 }, { localStorage, sessionStorage: memoryStore() }), 'local');
  const fresh = { localStorage, sessionStorage: memoryStore() };
  assert.deepEqual(resolveProgress(readProgress(''), fresh), { source: 'resume', level: 3, lives: 2 });
  assert.deepEqual(resolveProgress(readProgress('?v=2&level=8&lives=0'), fresh), { source: 'link', level: 8, lives: 0 });
  assert.equal(rememberProgress({ level: 8, lives: 0 }, fresh), 'local');
  assert.deepEqual(resolveProgress(readProgress('?v=9'), fresh), { source: 'resume', level: 8, lives: 0 });
});

test('tab and URL fallbacks work when browser storage fails', () => {
  const blocked = { getItem() { throw Error('Blocked'); }, setItem() { throw Error('Blocked'); } };
  const sessionStorage = memoryStore();
  const localStorage = memoryStore();
  rememberProgress({ level: 3, lives: 4 }, { localStorage, sessionStorage });
  const tabOnly = { localStorage: { ...localStorage, setItem: blocked.setItem }, sessionStorage };
  assert.equal(rememberProgress({ level: 3, lives: 1 }, tabOnly), 'tab');
  assert.deepEqual(resolveProgress(readProgress(''), tabOnly), { source: 'resume', level: 3, lives: 1 });
  assert.equal(rememberProgress({ level: 3, lives: 1 }, { localStorage: blocked, sessionStorage: blocked }), 'link');
  assert.equal(cleanProgressSearch('?ref=a%20b&%76=2&level=3&lives=1&ref=c'), '?ref=a%20b&ref=c');
  assert.equal(cleanProgressSearch('?v=1&level=3'), '');
});
