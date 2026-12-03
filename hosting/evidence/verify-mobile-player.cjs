const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, devices, webkit } = require(process.env.BOB_PLAYWRIGHT_MODULE || 'playwright');
const { PNG } = require(process.env.BOB_PNG_MODULE || 'pngjs');

const profile = process.argv[2] || 'android';
const level = Number(process.argv[3] || 1);
const base = process.env.BOB_TEST_URL || 'http://127.0.0.1:8765/';
const desktop = profile === 'desktop';
const phone = profile === 'iphone' ? devices['iPhone 13'] : devices['Pixel 7'];
const evidence = (label) => path.join(__dirname, `player-${profile}-${level}-${label}.png`);

async function verify() {
  const browser = profile === 'iphone' ? await webkit.launch() : await chromium.launch({
    executablePath: process.env.BOB_EDGE_PATH || undefined,
  });
  try {
    const context = await browser.newContext(desktop ? { viewport: { width: 1280, height: 900 } } : phone);
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.introCalls = window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function' ? [] : null;
      if (window.introCalls) speechSynthesis.speak = (utterance) => window.introCalls.push(utterance.text);
      if (!window.AudioNode || !window.ScriptProcessorNode) return;
      window.gamePeak = 0;
      const connect = AudioNode.prototype.connect;
      const monitoring = new WeakSet();
      AudioNode.prototype.connect = function (destination, ...options) {
        if (this instanceof ScriptProcessorNode && destination === this.context.destination && !monitoring.has(this)) {
          monitoring.add(this);
          const analyser = this.context.createAnalyser();
          const samples = new Float32Array(analyser.fftSize);
          connect.call(this, analyser);
          setInterval(() => {
            if (this.context.state !== 'running') return;
            analyser.getFloatTimeDomainData(samples);
            for (const sample of samples) window.gamePeak = Math.max(window.gamePeak, Math.abs(sample));
          }, 50);
        }
        return connect.call(this, destination, ...options);
      };
    });
    page.on('pageerror', (error) => console.log('Page error:', error.message));
    page.on('console', (message) => {
      if (/SDL_Init Error|Creating Window|unrecognized/i.test(message.text())) console.log(message.text());
    });

    await page.goto(`${base}?v=1&level=${level}`);
    const canvas = page.locator('#canvas');
    assert.equal(await page.title(), 'Bail Out Bob');
    await page.locator('#loading').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#notice').textContent(), 'Loading the game');
    console.log({ profile, level, audioConstructor: await page.evaluate(() => typeof (window.AudioContext ?? window.webkitAudioContext)) });
    await page.waitForFunction(() => document.querySelector('main[data-playing]') || !document.querySelector('#recover').hidden,
      null, { timeout: 125_000 });
    await page.locator('#loading').waitFor({ state: 'hidden' });
    await page.screenshot({ path: evidence('initial'), scale: 'css' });
    if (!await page.locator('main[data-playing]').count()) {
      const data = await canvas.evaluate((element) => element.toDataURL().split(',')[1]);
      fs.writeFileSync(evidence('guest'), Buffer.from(data, 'base64'));
    }
    assert.equal(await page.locator('main[data-playing]').count(), 1, await page.locator('#notice').textContent());
    assert.equal(new URL(page.url()).search, `?v=1&level=${level}`);
    assert.equal(await page.getByRole('button', { name: /Mute|Copy level link/ }).count(), 0);
    assert.deepEqual(await page.evaluate(() => window.introCalls ?? []), []);

    async function position(x, y) {
      const rect = await canvas.boundingBox();
      assert(rect);
      return { x: rect.x + x * rect.width / 800, y: rect.y + y * rect.height / 600 };
    }

    async function aim(x, y) {
      const point = await position(x, y);
      if (desktop) await page.mouse.click(point.x, point.y);
      else await page.touchscreen.tap(point.x, point.y);
      await page.waitForTimeout(350);
    }

    async function pixels(label) {
      return PNG.sync.read(await page.screenshot({ path: evidence(label), scale: 'css' }));
    }

    async function assertFit() {
      const size = await page.evaluate(() => ({
        width: innerWidth, height: innerHeight,
        scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight,
      }));
      assert(size.scrollWidth <= size.width && size.scrollHeight <= size.height, JSON.stringify(size));
      const topLeft = await position(155, 81);
      const bottomRight = await position(645, 519);
      assert(topLeft.x >= 0 && topLeft.y >= 0 && bottomRight.x <= size.width && bottomRight.y <= size.height);
      if (!desktop) {
        const buttons = await Promise.all(['up', 'left', 'right', 'down'].map((direction) =>
          page.getByRole('button', { name: `Move ${direction}`, exact: true }).boundingBox()));
        assert(buttons.every((box) => box && box.width >= 44 && box.height >= 44));
        const [up, left, right, down] = buttons;
        assert(up.x === down.x && left.y === right.y && left.x < up.x && up.x < right.x
          && up.y < left.y && left.y < down.y, 'D-pad buttons are arranged as a cross');
      }
    }

    async function redPixels(x, y) {
      const data = await canvas.evaluate((element) => element.toDataURL().split(',')[1]);
      const image = PNG.sync.read(Buffer.from(data, 'base64'));
      let red = 0;
      for (let iy = y - 5; iy <= y + 5; iy += 1) {
        for (let ix = x - 5; ix <= x + 5; ix += 1) {
          const index = (iy * image.width + ix) * 4;
          if (image.data[index] > 175 && image.data[index + 1] < 65 && image.data[index + 2] < 65) red += 1;
        }
      }
      return red;
    }

    await assertFit();
    if (level <= 2) {
      await pixels('spawn');
      assert(await redPixels(332, 315) > 6, 'Original Bob sprite at spawn');
      for (const x of [597, 615, 632]) {
        await aim(x, 94);
        assert(await redPixels(332, 315) > 6, 'Window control left the board in place');
      }
      const move = async (direction, x, y) => {
        await page.getByRole('button', { name: `Move ${direction}`, exact: true }).tap();
        // WebKit may paint the move late. Observe after one tap without repeating the input.
        for (let attempt = 0; attempt < 8; attempt += 1) {
          await page.waitForTimeout(180);
          if (await redPixels(x, y) > 6) {
            await pixels(`pad-${direction}`);
            return;
          }
        }
        await pixels(`pad-${direction}-failure`);
        assert.fail(`Bob did not move one square ${direction}`);
      };
      if (desktop) await aim(356, 315);
      else {
        await move('right', 356, 315);
        await move('left', 332, 315);
        await move('right', 356, 315);
        await move('up', 356, 292);
        await move('down', 356, 315);
      }
      await pixels('move');
      assert(await redPixels(356, 315) > 6, 'Bob moved to the adjacent square');

      const previous = await pixels('before-options');
      await aim(216, 115);
      const menu = await pixels('options');
      const point = await position(240, 150);
      const index = (Math.round(point.y) * menu.width + Math.round(point.x)) * 4;
      assert.notDeepEqual([...menu.data.subarray(index, index + 3)], [...previous.data.subarray(index, index + 3)],
        'The native Options menu opened');

      if (!desktop) await page.setViewportSize({ width: phone.viewport.height, height: phone.viewport.width });
      await assertFit();
      await aim(315, 315);
      if (desktop) await page.keyboard.press('Numpad2', { delay: 100 });
      else await move('down', 356, 338);
      await page.waitForTimeout(350);
      await pixels(desktop ? 'keypad' : 'landscape');
      assert(await redPixels(356, 338) > 6, 'Bob moved down after the menu was closed');
      if (await page.evaluate(() => typeof gamePeak === 'number' && !!Module.SDL2?.audioContext)) {
        await page.evaluate(() => { window.gamePeak = 0; });
        await aim(210, 471);
        await page.waitForFunction(() => window.gamePeak > 0.02, null, { timeout: 6000 });
      }
      assert.deepEqual(await page.evaluate(() => window.introCalls ?? []), [], 'Movement should use game audio only');
    }

    console.log({ profile, level, restored: true, fits: true, gesturesChecked: level <= 2,
      audioState: await page.evaluate(() => Module.SDL2?.audioContext?.state ?? null),
      outputPeak: await page.evaluate(() => window.gamePeak ?? null) });
  } finally {
    await browser.close();
  }
}

verify().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
