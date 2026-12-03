import { observeGame, watchGameCanvas } from './guest.mjs';
import { levelQuery, readProgress, starts } from './progress.mjs';

const canvas = document.querySelector('#canvas');
const player = document.querySelector('main');
const play = document.querySelector('#startbtn');
const notice = document.querySelector('#notice');
const recover = document.querySelector('#recover');
const requested = readProgress(location.search);
let recovery = history.state?.recoverLevelOne === true;
let playing = false;
let soundAvailable = true;
const findBoard = watchGameCanvas(canvas);

Config.locateRootBaseUrl = './runtime/';
Config.locateAppBaseUrl = './runtime/';
Config.urlParams = 'auto=false&root=minWine31v6&app=bailobob-aol&p=d:/BAILOBOB.EXE&work=d:/&sound=true';

const readyMessage = requested.valid ? 'Select Play to start.' : 'That level link is unavailable. Play starts at level 1.';
new MutationObserver(() => {
  if (!play.disabled && !isRunning) notice.textContent = readyMessage;
}).observe(play, { attributes: true, attributeFilter: ['disabled'] });

play.addEventListener('click', () => {
  const startLevel = recovery ? 1 : requested.level;
  notice.textContent = startLevel === 1 ? 'Starting the original game…' : `Restoring level ${startLevel}…`;
  try {
    observeGame({ canvas, fs: FS, findBoard, startLevel, levels: starts, onLevel: confirmLevel, onFailure: showFailure });
  } catch (error) {
    showFailure(error.message);
    return;
  }
  soundAvailable = startAudio();
  // The pinned web runtime reads Screen directly for its guest desktop size.
  // Keep that framebuffer stable while CSS adapts to the host viewport.
  Object.defineProperties(window.screen, {
    width: { value: canvas.width, configurable: true },
    height: { value: canvas.height, configurable: true },
  });
  start();
});

canvas.addEventListener('pointerdown', () => {
  canvas.focus({ preventScroll: true });
});
canvas.addEventListener('pointerup', resumeAudio);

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
    playing = true;
    player.dataset.playing = '';
    canvas.focus({ preventScroll: true });
    const fallback = requested.valid ? '' : 'That level link was unavailable. Started at level 1.';
    const sound = soundAvailable ? '' : 'Sound is unavailable in this browser.';
    notice.textContent = [fallback, sound].filter(Boolean).join(' ');
  }
}

function showFailure(message) {
  notice.textContent = message;
  recover.hidden = false;
  play.disabled = true;
}

recover.addEventListener('click', () => {
  history.replaceState({ recoverLevelOne: true }, '');
  location.reload();
});

const script = document.createElement('script');
script.src = 'runtime/boxedwine.js';
script.onerror = () => { notice.textContent = 'The emulator could not load. Reload the page to try again.'; };
document.body.append(script);
