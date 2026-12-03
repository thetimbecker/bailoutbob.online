import assert from 'node:assert/strict';
import { test } from 'node:test';
import { levelQuery, readProgress, starts } from './progress.mjs';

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
