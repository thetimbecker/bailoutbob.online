const assert = require('node:assert/strict');
const { chromium, devices, webkit } = require(process.env.BOB_PLAYWRIGHT_MODULE || 'playwright');

const profile = process.argv[2] || 'desktop';
const base = process.env.BOB_TEST_URL || 'http://127.0.0.1:8765/';
const mobile = profile !== 'desktop';
const settings = profile === 'iphone' ? devices['iPhone 13'] : devices['Pixel 7'];

async function verify() {
  const browser = profile === 'iphone' ? await webkit.launch() : await chromium.launch({
    executablePath: process.env.BOB_EDGE_PATH || undefined,
  });
  try {
    const context = await browser.newContext(mobile ? settings : { viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    const events = [];
    await page.route('**/_game-events', async (route) => {
      events.push(...route.request().postDataJSON());
      await route.fulfill({ status: 204 });
    });

    const ready = () => page.locator('main[data-playing]').waitFor({ timeout: 120_000 });
    async function progress(level, lives) {
      const expected = `?v=2&level=${level}&lives=${lives}`;
      await page.waitForFunction((query) => location.search === query, expected, { timeout: 12_000 })
        .catch((error) => { throw new Error(`Expected ${expected}. Current URL ${page.url()}.`, { cause: error }); });
    }
    async function aim(x, y) {
      const bounds = await page.locator('canvas').boundingBox();
      const left = bounds.x + x * bounds.width / 800;
      const top = bounds.y + y * bounds.height / 600;
      if (mobile) await page.touchscreen.tap(left, top);
      else await page.mouse.click(left, top);
    }
    async function expectEvent(event, detail, level) {
      const deadline = Date.now() + 20_000;
      while (!events.some((row) => row.event === event && row.detail === detail && row.level === level)) {
        if (Date.now() >= deadline) assert.fail(`Missing ${event}/${detail}/${level}: ${JSON.stringify(events)}`);
        await page.waitForTimeout(150);
      }
    }

    await page.goto(`${base}?v=1&level=1`);
    await ready();
    await progress(1, 4);
    await aim(356, 315);
    if (mobile) await page.getByRole('button', { name: 'Move down' }).tap();
    else await page.keyboard.press('Numpad2', { delay: 100 });
    await expectEvent('level', 'legacy', 1);
    await expectEvent('input', 'board', 1);
    await expectEvent('input', mobile ? 'dpad' : 'keyboard', 1);
    assert(!events.some((row) => row.event === 'input' && row.detail === (mobile ? 'keyboard' : 'dpad')));

    await aim(210, 471);
    await progress(1, 3);
    await page.reload();
    await ready();
    await progress(1, 3);
    console.log(`${profile}: level 1 restored with three lives`);
    for (const lives of [2, 1, 0]) {
      await aim(210, 471);
      await progress(1, lives);
    }
    await page.reload();
    await page.getByText('Game over on level 1.', { exact: true }).waitFor();
    await progress(1, 0);

    await page.goto(`${base}?v=2&level=1&lives=4`);
    await ready();
    await progress(1, 4);
    await expectEvent('progress_signal', 'higher_lives_link', 1);
    await page.goto(`${base}?v=2&level=2&lives=2`);
    await ready();
    await progress(2, 2);
    await aim(210, 471);
    await progress(2, 1);
    await expectEvent('progress_signal', 'higher_level_link', 2);
    console.log(`${profile}: native lives, reload, game over, controls, level events and link signals passed`);
  } finally {
    await browser.close();
  }
}

verify().catch((error) => { console.error(error); process.exitCode = 1; });
