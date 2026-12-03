import { guestKey, observeGame, watchGameCanvas } from './guest.mjs';
import { levelQuery, readProgress, starts } from './progress.mjs';

const canvas = document.querySelector('#canvas');
const player = document.querySelector('main');
const startButton = document.querySelector('#startbtn');
const loading = document.querySelector('#loading');
const notice = document.querySelector('#notice');
const recover = document.querySelector('#recover');
const directionPad = document.querySelector('#direction-pad');
const requested = readProgress(location.search);
let recovery = history.state?.recoverLevelOne === true;
let playing = false;
let soundAvailable = true;
let directionHeld = false;
let gameWindow;
let frameMayHaveMoved = false;
const findBoard = watchGameCanvas(canvas);

Config.locateRootBaseUrl = './runtime/';
Config.locateAppBaseUrl = './runtime/';
Config.urlParams = 'auto=false&root=minWine31v6&app=bailobob-aol&p=d:/BAILOBOB.EXE&work=d:/&sound=true';

const setupObserver = new MutationObserver(() => {
  if (!startButton.disabled) startGame();
});
setupObserver.observe(startButton, { attributes: true, attributeFilter: ['disabled'] });
const setupTimer = setTimeout(() => showFailure('The emulator files did not finish loading.'), 120_000);

function startGame() {
  setupObserver.disconnect();
  clearTimeout(setupTimer);
  const startLevel = recovery ? 1 : requested.level;
  try {
    observeGame({ canvas, fs: FS, findBoard, startLevel, levels: starts, onLevel: confirmLevel, onFailure: showFailure });
    soundAvailable = startAudio();
    // Keep the guest framebuffer stable while CSS adapts to the host viewport.
    Object.defineProperties(window.screen, {
      width: { value: canvas.width, configurable: true },
      height: { value: canvas.height, configurable: true },
    });
    start();
  } catch (error) {
    showFailure(error.message);
  }
}

canvas.addEventListener('pointerdown', () => {
  canvas.focus({ preventScroll: true });
});
canvas.addEventListener('mousedown', protectWindowControls, true);
canvas.addEventListener('touchstart', protectWindowControls, { capture: true, passive: false });
document.addEventListener('pointerdown', resumeAudio, true);
document.addEventListener('pointerup', resumeAudio, true);
document.addEventListener('keydown', resumeAudio, true);

function protectWindowControls(event) {
  if (!event.isTrusted || !playing) return;
  if (!gameWindow || frameMayHaveMoved) {
    const visibleWindow = findBoard();
    if (visibleWindow) {
      gameWindow = visibleWindow;
      frameMayHaveMoved = false;
    }
  }
  if (!gameWindow) return;
  const point = event.changedTouches?.[0] ?? event;
  const bounds = canvas.getBoundingClientRect();
  const x = (point.clientX - bounds.left) * canvas.width / bounds.width - gameWindow.x;
  const y = (point.clientY - bounds.top) * canvas.height / bounds.height - gameWindow.y;
  if (y < 0 || y >= 24 || x < 0 || x >= 490) return;
  if (x >= 430) {
    event.preventDefault();
    event.stopImmediatePropagation();
  } else {
    // Only a title-bar action can move the window. Rescan on the next input.
    frameMayHaveMoved = true;
  }
}

directionPad.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-keypad]');
  if (!button || !playing || directionHeld) return;
  if (event.detail > 0) canvas.focus({ preventScroll: true });
  const key = button.dataset.keypad;
  directionHeld = true;
  try {
    await guestKey(key, `Numpad${key}`, 96 + Number(key), { location: 3 });
  } finally {
    directionHeld = false;
  }
});

function resumeAudio() {
  Module.SDL2?.audioContext?.resume().catch(() => {});
}

function startAudio() {
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  if (Audio) {
    try {
      Module.SDL2 ??= {};
      Module.SDL2.audioContext ??= new Audio();
      resumeAudio();
      return true;
    } catch { /* SDL can still start with a silent device. */ }
  }
  ENV.SDL_AUDIODRIVER = 'dummy';
  Config.isSoundEnabled = false;
  return false;
}

function confirmLevel(level) {
  const query = levelQuery(level);
  if (location.search !== query || recovery) history.replaceState(null, '', query);
  recovery = false;
  if (!playing) {
    gameWindow = findBoard();
    playing = true;
    loading.hidden = true;
    player.dataset.playing = '';
    canvas.focus({ preventScroll: true });
    const fallback = requested.valid ? '' : 'That level link was unavailable. Started at level 1.';
    const sound = soundAvailable ? '' : 'Sound is unavailable in this browser.';
    notice.textContent = [fallback, sound].filter(Boolean).join(' ');
  }
}

function showFailure(message) {
  setupObserver.disconnect();
  clearTimeout(setupTimer);
  loading.hidden = true;
  notice.textContent = message;
  recover.hidden = false;
}

recover.addEventListener('click', () => {
  history.replaceState({ recoverLevelOne: true }, '');
  location.reload();
});

const script = document.createElement('script');
script.src = 'runtime/boxedwine.js';
script.onerror = () => showFailure('The emulator could not load.');
document.body.append(script);
