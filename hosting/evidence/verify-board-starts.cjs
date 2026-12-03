const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.BOB_PLAYWRIGHT_MODULE || 'playwright');
const { PNG } = require(process.env.BOB_PNG_MODULE || 'pngjs');

const url = process.env.BOB_TEST_URL || 'http://127.0.0.1:8765/';
const records = fs.readFileSync(path.resolve(__dirname, '../../bailobob-aol/BOARDS.BOB'));
const capture = path.join(__dirname, 'browser-board-starts.json');
const from = Number(process.env.BOB_PROBE_FROM || 2);
const results = from > 2 && fs.existsSync(capture) ? JSON.parse(fs.readFileSync(capture, 'utf8')) : [];

function red(image, x, y) {
  const offset = (y * image.width + x) * 4;
  return image.data[offset] >= 224 && image.data[offset + 1] <= 30 && image.data[offset + 2] <= 30;
}

function center(spawn) {
  return { x: 285 + (spawn % 15) * 23, y: 153 + Math.floor(spawn / 15) * 23 };
}

async function verify() {
  const browser = await chromium.launch({ executablePath: process.env.BOB_EDGE_PATH || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.addInitScript(() => {
      // Register before the player so the probe fixtures exist before the guest starts.
      const observer = new MutationObserver((mutations) => {
        if (!mutations.some(({ target }) => target.id === 'startbtn' && !target.disabled)) return;
        observer.disconnect();
        const gameDirectory = '/root/files/';
        const boards = FS.readFile(`${gameDirectory}BOARDS.BOB`);
        globalThis.boardProbe = null;
        for (let level = 2; level <= 30; level += 1) {
          FS.writeFile(`${gameDirectory}B${level}.BGM`, boards.subarray((level - 1) * 464, level * 464));
        }
        const read = FS.read;
        FS.read = function (stream, buffer, offset) {
          const count = read.apply(this, arguments);
          const file = stream.path?.replace(/\/+/g, '/');
          if (count === 464 && /^\/root\/files\/(?:BOARDS\.BOB|B\d+\.BGM)$/i.test(file ?? '')) {
            globalThis.boardProbe = {
              file: stream.path,
              lives: buffer[offset] | buffer[offset + 1] << 8,
              level: buffer[offset + 2] | buffer[offset + 3] << 8,
              spawn: (buffer[offset + 4] & 0xff) | (buffer[offset + 5] & 0xff) << 8,
            };
          }
          return count;
        };
      });
      observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['disabled'] });
    });

    await page.goto(url);
    await page.locator('main[data-playing]').waitFor({ timeout: 125_000 });
    const canvas = page.locator('#canvas');
    const first = PNG.sync.read(await canvas.screenshot());
    const start = center(records.readUInt16LE(4));
    const mask = [];
    for (let dy = -10; dy <= 10; dy += 1) {
      for (let dx = -10; dx <= 10; dx += 1) {
        if (red(first, start.x + dx, start.y + dy)) mask.push([dx, dy]);
      }
    }
    assert(mask.length > 20, 'Could not locate the original Bob sprite at the level 1 start');

    const levels = [1, ...Array.from({ length: 31 - from }, (_, index) => from + index)];
    for (const level of levels) {
      if (level > 1) {
        await page.keyboard.press('F3', { delay: 100 });
        await page.waitForTimeout(900);
        for (const key of `b${level}`) await page.keyboard.press(key, { delay: 100 });
        await page.keyboard.press('Enter', { delay: 100 });
      }
      try {
        await page.waitForFunction((expected) => globalThis.boardProbe?.level === expected, level, { timeout: 8_000 });
      } catch (error) {
        await canvas.screenshot({ path: path.join(__dirname, 'browser-board-probe-failure.png') });
        console.log({ wanted: level, observed: await page.evaluate(() => globalThis.boardProbe) });
        throw error;
      }
      const observed = await page.evaluate(() => globalThis.boardProbe);
      assert.equal(observed.lives, 4);
      assert.equal(observed.spawn, records.readUInt16LE((level - 1) * 464 + 4));
      const wanted = center(observed.spawn);
      let matching = 0;
      let imageBytes;
      for (let frame = 0; frame < 24; frame += 1) {
        imageBytes = await canvas.screenshot();
        const image = PNG.sync.read(imageBytes);
        matching = mask.filter(([dx, dy]) => red(image, wanted.x + dx, wanted.y + dy)).length;
        if (matching / mask.length >= 0.9) break;
        await page.waitForTimeout(150);
      }
      const visible = matching / mask.length >= 0.9;
      if (!visible) {
        const failure = path.join(__dirname, `browser-board-${level}-sprite-mismatch.png`);
        fs.writeFileSync(failure, imageBytes);
        console.log(`Level ${level}: original record loaded, sprite check needs review (${matching}/${mask.length})`);
        process.exitCode = 1;
      } else {
        console.log(`Level ${level}: ${observed.lives} lives, Bob visible at square ${observed.spawn}`);
      }
      const prior = results.findIndex((result) => result.level === level);
      const evidence = { ...observed, matchingRedPixels: matching, baselineRedPixels: mask.length };
      if (prior === -1) results.push(evidence);
      else results[prior] = evidence;
      fs.writeFileSync(capture, JSON.stringify(results, null, 2) + '\n');
    }
    await canvas.screenshot({ path: path.join(__dirname, 'browser-board-30.png') });
  } finally {
    await browser.close();
  }
}

verify().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
