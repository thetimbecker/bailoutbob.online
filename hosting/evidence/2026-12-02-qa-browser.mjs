import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

const origin = 'http://127.0.0.1:8765';
const browserEndpoint = process.argv[2];
const browserName = process.argv[3];
const routeOnly = process.argv[4] === 'route';
const runSuffix = process.argv[5] || '';
const routeMode = process.argv[6];
const source = await (await fetch(origin + '/progress.mjs')).text();
const { starts, readProgress, levelQuery } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const levels = Object.keys(starts).map(Number);
const centeredBuild = levels.length > 1;
const invalid = ['?v=1', '?level=1', '?v=2&level=1', '?v=1&v=1&level=1',
  '?v=1&level=1&%6cevel=1', '?v=1&level=%', '?v=1&level=%C0%AF',
  '?v=1&level=01', '?v=1&level=%2B1', '?v=1&level=-1', '?v=1&level=+1',
  '?v=1&level=1.0', '?v=1&level=0', '?v=1&level=9007199254740992'];
const unsupported = Math.max(...levels) + 1;
invalid.push('?v=1&level=' + unsupported);
for (const search of invalid) assert.deepEqual(readProgress(search), { level: 1, valid: false }, search);
for (const search of ['', '?utm_campaign=local&ignored=%', '?%76=%31&level=%31']) {
  assert.deepEqual(readProgress(search), { level: 1, valid: true }, search);
}
for (const level of levels) {
  assert.equal(levelQuery(level), '?v=1&level=' + level);
  assert.deepEqual(readProgress(levelQuery(level) + '&extra=1'), { level, valid: true });
}
assert.throws(() => levelQuery(unsupported), RangeError);
const hashes = {};
for (const name of ['progress.mjs', 'player.js', 'runtime/bailobob-aol.zip']) {
  const bytes = await (await fetch(origin + '/' + name)).arrayBuffer();
  hashes[name] = createHash('sha256').update(Buffer.from(bytes)).digest('hex');
}
console.log(JSON.stringify({ urlUnitAssertions: invalid.length + 4 + 2 * levels.length, levels, hashes }));
if (!browserEndpoint) process.exit();

const version = await (await fetch(browserEndpoint + '/json/version')).json();
console.log(JSON.stringify({ Browser: version.Browser, userAgent: version['User-Agent'] }));
const socket = new WebSocket(version.webSocketDebuggerUrl);
const pending = new Map();
let sequence = 0;
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data);
  const request = pending.get(message.id);
  if (!request) return;
  pending.delete(message.id);
  if (message.error) request.reject(new Error(request.method + ': ' + message.error.message));
  else request.resolve(message.result);
});
function send(method, params = {}, sessionId) {
  const id = ++sequence;
  socket.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((resolve, reject) => pending.set(id, { method, resolve, reject }));
}

const audioProbe = `(() => {
  const originalConnect = AudioNode.prototype.connect;
  window.qaAudio = { points: [], links: [], marks: [], samples: [] };
  AudioNode.prototype.connect = function (dest, ...args) {
    const result = originalConnect.call(this, dest, ...args);
    window.qaAudio.links.push([Math.round(performance.now()), this.constructor.name, dest.constructor.name]);
    if (dest instanceof AudioDestinationNode && (this instanceof GainNode || this instanceof ScriptProcessorNode)) {
      const capture = this.context.createAnalyser();
      capture.fftSize = 1024;
      originalConnect.call(this, capture);
      const data = new Float32Array(capture.fftSize);
      setInterval(() => {
        capture.getFloatTimeDomainData(data);
        const rms = Math.sqrt(data.reduce((sum, sample) => sum + sample * sample, 0) / data.length);
        window.qaAudio.points.push([Math.round(performance.now()), this.constructor.name, this.gain?.value, rms]);
        if (rms > 0.003 && window.qaAudio.samples.length < 240) {
          window.qaAudio.samples.push([Math.round(performance.now()), this.constructor.name, this.context.sampleRate, Array.from(data, value => Math.round(value * 32767))]);
        }
      }, 50);
    }
    return result;
  };
})();`;

async function run(link, label, checkReload) {
  const { browserContextId } = await send('Target.createBrowserContext');
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const page = (method, params) => send(method, params, sessionId);
  const evaluate = async (expression) => (await page('Runtime.evaluate', { expression, returnByValue: true })).result.value;
  const survey = () => evaluate(`JSON.stringify({
    search: location.search, notice: document.querySelector('#notice')?.textContent,
    playDisabled: document.querySelector('#startbtn')?.disabled, muteDisabled: document.querySelector('#mute')?.disabled,
    copyDisabled: document.querySelector('#copy')?.disabled, audioState: window.Module?.SDL2?.audioContext?.state,
    audioLinks: window.qaAudio?.links.length, canvas: document.querySelector('canvas')?.getBoundingClientRect().toJSON()
  })`).then(JSON.parse);
  async function click(x, y) {
    await page('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await page('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await delay(100);
    await page('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await delay(400);
  }
  async function clickSelector(selector) {
    const center = await evaluate(`(() => {const r = document.querySelector('${selector}').getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]})()`);
    await click(...center);
  }
  async function screenshot(phase) {
    const { data } = await page('Page.captureScreenshot', { format: 'png' });
    await writeFile(new URL(`./qa-${browserName}-${label}${runSuffix}-${phase}.png`, import.meta.url), Buffer.from(data, 'base64'));
  }
  async function boot(reload = false) {
    if (reload) await page('Page.reload', { ignoreCache: true });
    else await page('Page.navigate', { url: origin + link });
    const start = Date.now();
    let before;
    do {
      await delay(250);
      before = await survey();
    } while (before.playDisabled !== false && Date.now() - start < 30000);
    console.log(JSON.stringify({ label, reload, phase: 'before-play', elapsedMs: Date.now() - start, ...before }));
    assert.equal(before.playDisabled, false);
    await clickSelector('#startbtn');
    if (centeredBuild) {
      const clicked = Date.now();
      while ((await survey()).copyDisabled !== false && Date.now() - clicked < 70000) await delay(500);
      await delay(1200);
    } else {
      await delay(32000);
    }
    console.log(JSON.stringify({ label, reload, phase: 'after-play', elapsedMs: Date.now() - start, ...await survey() }));
    await screenshot(reload ? 'reload' : 'initial');
  }
  try {
    await page('Page.enable');
    await page('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await page('Page.addScriptToEvaluateOnNewDocument', { source: audioProbe });
    await boot();
    if (label === 'level-1' || routeOnly) {
      const { canvas } = await survey();
      const translatedClick = (x, y) => click(canvas.x + x + (centeredBuild ? 113 : 0), canvas.y + y - (centeredBuild ? 134 : 0));
      const mark = (event) => evaluate(`window.qaAudio.marks.push([${JSON.stringify(event)}, Math.round(performance.now())])`);
      const key = async (code, name, vk) => {
        for (const type of ['rawKeyDown', 'keyUp']) {
          await page('Input.dispatchKeyEvent', { type, code, key: name, windowsVirtualKeyCode: vk, isKeypad: code.startsWith('Numpad') });
          if (type === 'rawKeyDown') await delay(100);
        }
        await delay(400);
      };
      if (routeOnly) {
        await translatedClick(150, 227);
        await translatedClick(102, 249);
        await screenshot('options-before-mode');
        if (label === 'effects') {
          await key('Home', 'Home', 36);
          await key('ArrowDown', 'ArrowDown', 40);
          await key('Enter', 'Enter', 13);
          await translatedClick(102, 249);
        }
        await screenshot('options-selected');
        await key('Escape', 'Escape', 27);
        await translatedClick(244, 450);
        for (let step = 1; step <= 16; step++) {
          await mark('right-' + step);
          await key('Numpad6', '6', 102);
          if ([2, 7, 11, 13, 15, 16].includes(step)) await screenshot('right-' + step);
          if ((await survey()).search === '?v=1&level=2') break;
          await delay(300);
        }
        await delay(1800);
        await screenshot('after-route');
        console.log(JSON.stringify({ label, phase: 'after-route', ...await survey() }));
        for (const test of ['give-up', 'muted-give-up', 'unmuted-give-up']) {
          if (test !== 'give-up' && !(await survey()).muteDisabled) await clickSelector('#mute');
          await mark(test);
          await key('KeyG', 'g', 71);
          await delay(1900);
        }
        await writeFile(new URL(`./qa-${browserName}-audio-${label}${runSuffix}.json`, import.meta.url), JSON.stringify(await evaluate('window.qaAudio')));
        return;
      }
      await key('Numpad6', '6', 102);
      await screenshot('keypad-6');
      await translatedClick(221, 450);
      await delay(500);
      await screenshot('mouse-adjacent');
      await key('Numpad6', 'ArrowRight', 39);
      await screenshot('keypad-6-numlock-off-form');
      await mark('give-up');
      await key('KeyG', 'g', 71);
      await delay(1600);
      await screenshot('give-up');
      await writeFile(new URL(`./qa-${browserName}-audio-level-1.json`, import.meta.url), JSON.stringify(await evaluate('window.qaAudio')));
    }
    let copiedUrl;
    if (!(await survey()).copyDisabled) {
      await send('Browser.grantPermissions', { origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'], browserContextId });
      await clickSelector('#copy');
      const result = await page('Runtime.evaluate', {
        expression: `navigator.clipboard.readText().catch(() => document.querySelector('#link').value)`,
        awaitPromise: true,
        returnByValue: true,
      });
      copiedUrl = result.result.value;
      console.log(JSON.stringify({ label, phase: 'copy', ...await survey(), copiedUrl }));
    }
    if (checkReload) await boot(true);
    return copiedUrl;
  } finally {
    await send('Target.disposeBrowserContext', { browserContextId });
  }
}
try {
  if (routeOnly) {
    for (const mode of ['effects', 'comedic']) {
      if (!routeMode || routeMode === mode) await run('/?level=1&v=1&extra=qa', mode, false);
    }
  } else {
    let copy;
    for (const level of levels) {
      copy = await run('/' + levelQuery(level), 'level-' + level, level === levels.at(-1));
    }
    if (copy?.startsWith(origin + '/')) await run(copy.slice(origin.length), 'copied-level-' + levels.at(-1), false);
    if (browserName === 'edge') await run('/?v=1&level=' + unsupported, 'invalid-level', false);
  }
} finally {
  socket.close();
}
