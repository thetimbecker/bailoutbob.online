const assert = require('node:assert/strict');
const { chromium, devices, webkit } = require(process.env.BOB_PLAYWRIGHT_MODULE || 'playwright');

const profile = process.argv[2] || 'desktop';
const storageDisabled = process.argv.includes('--storage-off');
const mobile = profile !== 'desktop';
const base = process.env.BOB_TEST_URL || 'http://127.0.0.1:8772/';

async function verify() {
  const browser = profile === 'iphone' ? await webkit.launch() : await chromium.launch({
    executablePath: process.env.BOB_EDGE_PATH || undefined,
  });
  let page;
  try {
    const options = mobile ? devices[profile === 'iphone' ? 'iPhone 13' : 'Pixel 7']
      : { viewport: { width: 1280, height: 900 } };
    const context = await browser.newContext(options);
    page = await context.newPage();
    if (storageDisabled) await page.addInitScript(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith('bailoutbob-save-v1:')) throw new DOMException('Storage denied for test', 'QuotaExceededError');
        return set.call(this, key, value);
      };
    });
    const ready = () => page.locator('main[data-playing]').waitFor({ timeout: 120_000 });
    const lives = (count) => page.waitForFunction((n) => location.search.endsWith(`&lives=${n}`), count);
    const openFile = () => aim(174, 115);
    const nativeFile = async (name) => {
      for (const key of name) await page.keyboard.press(key, { delay: 90 });
      await page.keyboard.press('Enter', { delay: 120 });
    };
    async function aim(x, y) {
      const bounds = await page.locator('canvas').boundingBox();
      const left = bounds.x + x * bounds.width / 800;
      const top = bounds.y + y * bounds.height / 600;
      if (mobile) await page.touchscreen.tap(left, top);
      else await page.mouse.click(left, top, { delay: 100 });
      await page.waitForTimeout(400);
    }
    async function menuChecks() {
      for (const row of [134, 151, 169]) {
        await aim(211, 115);
        await aim(230, row);
        await aim(211, 115);
        const checks = await page.locator('canvas').evaluate((source) => {
          const canvas = document.createElement('canvas');
          canvas.width = source.width;
          canvas.height = source.height;
          const image = canvas.getContext('2d');
          image.drawImage(source, 0, 0);
          return [134, 151, 169].map((y) => {
            const { data } = image.getImageData(195, y - 3, 8, 7);
            return data.filter((value, index) => index % 4 === 0 && value === 0
              && data[index + 1] === 0 && data[index + 2] === 0).length >= 3;
          });
        });
        assert.deepEqual(checks, [134, 151, 169].map((entry) => entry === row));
        await aim(650, 110);
      }
      for (const row of [135, 152, 168]) {
        await aim(258, 115);
        await aim(289, row);
        await page.getByRole('dialog', { name: 'Bail Out Bob help' }).waitFor();
        await page.getByRole('button', { name: 'Close help' }).click();
      }
      if (!mobile) {
        await page.keyboard.press('F1', { delay: 100 });
        await page.getByRole('dialog', { name: 'Bail Out Bob help' }).waitFor();
        await page.getByRole('button', { name: 'Close help' }).click();
      }
    }

    await page.goto(base);
    await ready();
    await openFile();
    await aim(195, 203);
    await page.waitForFunction(() => FS.analyzePath('/root/files/BOARDS.BOB').exists);
    if (!mobile) {
      await page.keyboard.press('Alt+f', { delay: 100 });
      await page.waitForTimeout(350);
      await page.keyboard.press('End', { delay: 100 });
      await page.keyboard.press('Enter', { delay: 100 });
      await page.waitForTimeout(450);
    }
    await aim(210, 471);
    await lives(3);
    console.log(`${profile}: Exit ignored and gameplay continued`);

    if (!storageDisabled) await menuChecks();

    await openFile();
    await aim(208, 161);
    if (mobile) {
      await page.getByRole('textbox', { name: 'Save name' }).fill('START');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
    } else {
      await page.waitForTimeout(1000);
      await nativeFile('start');
    }
    const message = storageDisabled ? 'Saved START.BGM for this tab. Reloading or closing the page will lose this save.'
      : 'Saved START.BGM in this browser.';
    await page.getByText(message, { exact: true }).waitFor({ timeout: 12000 });
    if (storageDisabled) {
      assert(await page.evaluate(() => FS.analyzePath('/root/files/START.BGM').exists));
      console.log(`${profile}: storage failure warning shown and native save kept in memory`);
      return;
    }
    const state = await context.storageState();
    await context.close();
    page = await (await browser.newContext({ ...options, storageState: state })).newPage();
    await page.goto(`${base}?v=2&level=1&lives=2`);
    await ready();
    await lives(2);
    assert.deepEqual(await page.evaluate(() => FS.readdir('/root/files').filter((name) => name.endsWith('.BGM'))),
      ['START.BGM'], 'The user save survived and the temporary progress-link file was removed');

    await openFile();
    await aim(208, 177);
    if (mobile) {
      await page.getByRole('combobox', { name: 'Saved game' }).selectOption('START.BGM');
      await page.getByRole('button', { name: 'Restore', exact: true }).click();
    } else {
      await page.waitForTimeout(1000);
      await nativeFile('start');
    }
    await lives(3);
    await aim(258, 115);
    await aim(283, 196);
    await aim(402, 398);
    await openFile();
    await aim(207, 135);
    await aim(368, 328);
    await lives(4);
    console.log(`${profile}: menu help and named save/restore passed across browser sessions`);
  } catch (error) {
    if (page && process.env.BOB_MENU_SCREENSHOT) await page.screenshot({ path: process.env.BOB_MENU_SCREENSHOT });
    throw error;
  } finally {
    await browser.close();
  }
}

verify().catch((error) => { console.error(error); process.exitCode = 1; });
