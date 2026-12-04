import { guestFileCommand, guestKey, observeGame, watchGameCanvas } from './guest.mjs';
import { cleanProgressSearch, isLevel, levelQuery, readProgress, rememberProgress, requestedStart, starts } from './progress.mjs';
import { gameEvent, progressSignals } from './game-events.mjs';
import { mountSavedGames } from './saves.mjs';

// Boxedwine writes emulator speed and guest captions through document.title.
// Keep the page's own tab title and avoid repeated browser title updates.
Object.defineProperty(document, 'title', {
  ...Object.getOwnPropertyDescriptor(Document.prototype, 'title'),
  set() {},
});

const canvas = document.querySelector('#canvas');
const captionIcon = document.querySelector('#caption-icon');
const captionPress = document.querySelector('#caption-press');
const player = document.querySelector('main');
const startButton = document.querySelector('#startbtn');
const loading = document.querySelector('#loading');
const notice = document.querySelector('#notice');
const recover = document.querySelector('#recover');
const directionPad = document.querySelector('#direction-pad');
const creditsShortcut = document.querySelector('a.desktop-shortcut');
const configShortcut = document.querySelector('#config-shortcut');
const configDialog = document.querySelector('#game-config');
const configLevel = document.querySelector('#config-level');
const helpDialog = document.querySelector('#game-help');
const fileDialog = document.querySelector('#game-file');
const saveNameInput = fileDialog.querySelector('input');
const restoreNameSelect = fileDialog.querySelector('select');
const fileSubmit = fileDialog.querySelector('button[type=submit]');
let pendingFileCommand;
const landing = readProgress(location.search);
const requested = requestedStart(landing, history.state);
let pendingStart = requested.source === 'level_select' || history.state?.recoverLevelOne === true;
let playing = false;
let progress;
let soundAvailable = true;
let directionHeld = false;
let gameWindow;
let frameMayHaveMoved = false;
let blockedMenuRelease;
let captionRefresh;
let movingCaption = false;
let captionRelease;
const screenView = watchGameCanvas(canvas);
const { findBoard, readMenu, readCaption } = screenView;

Config.locateRootBaseUrl = './runtime/';
Config.locateAppBaseUrl = './runtime/';
Config.urlParams = 'auto=false&root=minWine31v6&app=bailobob-aol&p=d:/BAILOBOB.EXE&work=d:/&sound=true';

const setupObserver = new MutationObserver(() => {
  if (!startButton.disabled) startGame();
});
setupObserver.observe(startButton, { attributes: true, attributeFilter: ['disabled'] });
let setupTimer;

function startGame() {
  setupObserver.disconnect();
  clearTimeout(setupTimer);
  const { level: startLevel, lives: startLives } = requested;
  try {
    const watchSaves = mountSavedGames(FS);
    observeGame({ canvas, fs: FS, screen: screenView, startLevel, startLives, levels: starts,
      onProgress: confirmProgress, onFailure: showFailure });
    watchSaves((name, persistent) => {
      notice.textContent = persistent ? `Saved ${name} in this browser.`
        : `Saved ${name} for this tab. Reloading or closing the page will lose this save.`;
    });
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

canvas.addEventListener('pointerdown', (event) => {
  canvas.focus({ preventScroll: true });
  if (!event.isTrusted || event.button !== 0 || !progress?.lives) return;
  const point = gamePoint(event);
  if (point && point.x >= 120 && point.x < 465 && point.y >= 61 && point.y < 406) {
    gameEvent('input', progress.level, 'board');
  }
});
canvas.addEventListener('mousedown', protectWindowControls, true);
canvas.addEventListener('touchstart', protectWindowControls, { capture: true, passive: false });
for (const type of ['mousedown', 'mouseup', 'touchstart', 'touchend']) {
  canvas.addEventListener(type, protectMenuCommands, { capture: true, passive: false });
}
window.addEventListener('keydown', protectMenuKeys, true);
window.addEventListener('keyup', (event) => {
  if (playing && ['F2', 'F3', 'Escape', 'Enter'].includes(event.key)) refreshCaptionSoon();
});
for (const type of ['pointerup', 'pointercancel']) {
  window.addEventListener(type, () => {
    if (movingCaption) refreshCaptionSoon();
    if (!captionPress.hidden) {
      clearTimeout(captionRelease);
      captionRelease = setTimeout(() => { captionPress.hidden = true; }, 110);
    }
  });
}
window.addEventListener('blur', () => { captionPress.hidden = true; });
document.addEventListener('pointerdown', resumeAudio, true);
document.addEventListener('pointerup', resumeAudio, true);
document.addEventListener('keydown', resumeAudio, true);
window.addEventListener('keydown', (event) => {
  if (event.isTrusted && progress?.lives && !event.repeat && event.target === canvas
    && /^Numpad[1-9]$/.test(event.code) && !event.ctrlKey && !event.altKey && !event.metaKey) {
    gameEvent('input', progress.level, 'keyboard');
  }
});

function gamePoint(point) {
  if (!gameWindow || frameMayHaveMoved) {
    const visibleWindow = findBoard();
    if (visibleWindow) {
      gameWindow = visibleWindow;
      frameMayHaveMoved = false;
    }
  }
  if (!gameWindow) return null;
  const bounds = canvas.getBoundingClientRect();
  return { x: (point.clientX - bounds.left) * canvas.width / bounds.width - gameWindow.x,
    y: (point.clientY - bounds.top) * canvas.height / bounds.height - gameWindow.y };
}

function protectWindowControls(event) {
  if (!event.isTrusted || !playing) return;
  const point = gamePoint(event.changedTouches?.[0] ?? event);
  if (!point) return;
  const { x, y } = point;
  if (y < 0 || y >= 24 || x < 0 || x >= 490) return;
  if (x >= 430 || x < 20 || event.button === 2 || event.detail > 1) {
    if ((event.button ?? 0) === 0 && y >= 6 && y < 20) {
      const button = [435, 451, 469].find((left) => x >= left && x < left + 16);
      if (button !== undefined) {
        clearTimeout(captionRelease);
        captionPress.style.setProperty('--press-x', `${(gameWindow.x + button) / canvas.width * 100}%`);
        captionPress.style.setProperty('--press-y', `${(gameWindow.y + 6) / canvas.height * 100}%`);
        captionPress.hidden = false;
      }
    }
    intercept(event);
  } else {
    // Only a title-bar action can move the window. Rescan on the next input.
    frameMayHaveMoved = true;
    movingCaption = true;
    captionIcon.hidden = true;
  }
}

function updateCaptionIcon() {
  const color = gameWindow && readCaption(gameWindow);
  captionIcon.hidden = !color;
  if (!color) return;
  const layer = captionIcon.parentElement;
  layer.style.setProperty('--window-x', `${gameWindow.x / canvas.width * 100}%`);
  layer.style.setProperty('--window-y', `${gameWindow.y / canvas.height * 100}%`);
  captionIcon.style.backgroundColor = color;
}

function refreshCaptionSoon() {
  clearTimeout(captionRefresh);
  captionRefresh = setTimeout(() => {
    if (movingCaption) {
      gameWindow = findBoard() ?? gameWindow;
      movingCaption = false;
    }
    updateCaptionIcon();
  }, 240);
}

function intercept(event) {
  event.preventDefault();
  event.stopImmediatePropagation();
}

async function dismissGuestMenu() {
  await guestKey('Escape', 'Escape', 27);
  await guestKey('Escape', 'Escape', 27);
}

function protectMenuCommands(event) {
  if (!event.isTrusted || !playing || (event.button ?? 0) !== 0) return;
  if (event.type === blockedMenuRelease) {
    blockedMenuRelease = undefined;
    intercept(event);
    return;
  }
  if (event.type === 'mousedown' || event.type === 'touchstart') blockedMenuRelease = undefined;
  const point = gamePoint(event.changedTouches?.[0] ?? event);
  if (!point) return;
  const { x, y } = point;
  if ((event.type === 'mouseup' || event.type === 'touchend')
    && (y < 135 || captionIcon.hidden || captionIcon.style.backgroundColor === 'rgb(128, 128, 128)')) refreshCaptionSoon();
  if (x >= 4 && x < 128 && y >= 69 && y < 133 && readMenu(gameWindow, 'file')) {
    if (y >= 112) {
      interceptMenuPointer(event);
      void dismissGuestMenu();
      return;
    }
    if (y < 108 && event.changedTouches) {
      interceptMenuPointer(event);
      void dismissGuestMenu();
      openTouchFileDialog(y < 89 ? 'save' : 'restore');
      return;
    }
  }
  if (x >= 86 && x < 197 && y >= 43 && y < 96 && readMenu(gameWindow, 'help')) {
    interceptMenuPointer(event);
    void dismissGuestMenu().then(() => openHelp(y < 62 ? 'contents' : y < 79 ? 'play' : 'commands'));
  }
}

function interceptMenuPointer(event) {
  if (event.type === 'mousedown') blockedMenuRelease = 'mouseup';
  if (event.type === 'touchstart') blockedMenuRelease = 'touchend';
  intercept(event);
}

function protectMenuKeys(event) {
  if (!event.isTrusted || !playing || event.target !== canvas) return;
  const key = event.key.toLowerCase();
  if (event.altKey && (key === 'f4' || key === ' ')) {
    intercept(event);
    return;
  }
  if (key === 'f1') {
    intercept(event);
    openHelp('contents');
    return;
  }
  if (!['enter', ' ', 'e', 'x', 'c', 'h'].includes(key) || !gameWindow) return;
  const file = readMenu(gameWindow, 'file');
  if (file && (key === 'e' || key === 'x' || (['enter', ' '].includes(key) && file.selected === 'exit'))) {
    intercept(event);
    void dismissGuestMenu();
    return;
  }
  const help = readMenu(gameWindow, 'help');
  const topic = key === 'h' ? 'play' : ['enter', ' '].includes(key) ? help?.selected : null;
  if (help && ['contents', 'play', 'commands'].includes(topic)) {
    intercept(event);
    void dismissGuestMenu();
    openHelp(topic);
  }
}

function openHelp(topic) {
  if (helpDialog.open) return;
  helpDialog.showModal();
  if (topic !== 'contents') helpDialog.querySelector(`#help-${topic}`).scrollIntoView({ block: 'nearest' });
}

function openTouchFileDialog(command) {
  if (fileDialog.open || pendingFileCommand) return;
  const saving = command === 'save';
  saveNameInput.value = '';
  const names = FS.readdir('/root/files').filter((name) => /\.bgm$/i.test(name)).sort();
  restoreNameSelect.replaceChildren(...names.map((name) => new Option(name, name)));
  fileDialog.querySelector('h2').textContent = saving ? 'Save Game' : 'Restore Game';
  fileDialog.querySelector('[data-empty]').hidden = saving || names.length > 0;
  saveNameInput.closest('label').hidden = !saving;
  fileDialog.querySelector('#save-name-hint').hidden = !saving;
  saveNameInput.disabled = !saving;
  restoreNameSelect.closest('label').hidden = saving || !names.length;
  fileSubmit.textContent = saving ? 'Save' : 'Restore';
  fileSubmit.disabled = !saving && !names.length;
  fileDialog.dataset.command = command;
  fileDialog.showModal();
  if (saving) saveNameInput.focus();
}

fileDialog.querySelector('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const command = fileDialog.dataset.command;
  const name = command === 'save' ? saveNameInput.value
    : restoreNameSelect.value.replace(/^([^.]+)\.BGM$/i, '$1');
  if (!name || pendingFileCommand) return;
  pendingFileCommand = true;
  fileDialog.close();
  canvas.focus({ preventScroll: true });
  try {
    await guestFileCommand(command, name);
  } finally {
    pendingFileCommand = false;
  }
});
fileDialog.querySelector('[data-cancel]').addEventListener('click', () => fileDialog.close());
function openConfig() {
  configLevel.value = progress?.level ?? requested.level;
  configDialog.showModal();
  configLevel.select();
}

let lastShortcutTap;
for (const shortcut of [configShortcut, creditsShortcut]) {
  shortcut.addEventListener('click', (event) => {
    if (shortcut === creditsShortcut && (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) return;
    let open = event.detail === 0 || event.detail === 2;
    if (event.pointerType === 'touch') {
      open = lastShortcutTap?.shortcut === shortcut && event.timeStamp - lastShortcutTap.at <= 450;
      lastShortcutTap = open ? undefined : { shortcut, at: event.timeStamp };
    }
    if (!open) {
      event.preventDefault();
      shortcut.focus({ preventScroll: true });
    } else if (shortcut === configShortcut) {
      openConfig();
    }
  });
}
// Handle activation before the emulator's keyboard listener consumes Enter.
window.addEventListener('keydown', (event) => {
  const { target, key } = event;
  if (target !== configShortcut && target !== creditsShortcut) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (key !== 'Enter' && !(key === ' ' && target === configShortcut)) return;
  intercept(event);
  if (!event.repeat) target.click();
}, true);
for (const control of configDialog.querySelectorAll('[data-cancel]')) {
  control.addEventListener('click', () => configDialog.close());
}
configDialog.querySelector('form').addEventListener('submit', (event) => {
  event.preventDefault();
  const level = Number(configLevel.value);
  if (isLevel(level)) restartGame({ selectedLevel: level });
});
// Keep the emulator's window-level key listeners out of the level picker.
for (const type of ['keydown', 'keypress', 'keyup']) {
  window.addEventListener(type, (event) => {
    if (configDialog.open && configDialog.contains(event.target)) event.stopImmediatePropagation();
  }, true);
}
for (const dialog of [helpDialog, fileDialog]) {
  dialog.addEventListener('keydown', (event) => event.stopPropagation());
  dialog.addEventListener('close', () => canvas.focus({ preventScroll: true }));
}

directionPad.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-keypad]');
  if (!button || !progress?.lives || directionHeld) return;
  if (event.isTrusted) gameEvent('input', progress.level, 'dpad');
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

function saveCheckpoint(level, lives) {
  const storage = rememberProgress({ level, lives });
  const url = new URL(location.href);
  url.search = cleanProgressSearch(url.search);
  const fallback = storage === 'link' ? levelQuery(level, lives) : '';
  if (fallback) url.search += url.search ? `&${fallback.slice(1)}` : fallback;
  if (url.href !== location.href || pendingStart) history.replaceState(null, '', url);
  creditsShortcut.href = `credits.html${fallback}`;
  return storage;
}

function confirmProgress(level, lives, board, nativeBoard) {
  if (!progress && !pendingStart) progressSignals(landing);
  if (lives > 0 && (level !== progress?.level || progress.lives === 0)) {
    let source = requested.source;
    if (progress) source = nativeBoard ? (level === progress.level + 1 ? 'advanced' : 'native_start') : 'native_restore';
    gameEvent('level', level, source);
  }
  progress = { level, lives };
  const storage = saveCheckpoint(level, lives);
  pendingStart = false;
  gameWindow = board;
  updateCaptionIcon();
  if (!playing) {
    playing = true;
    loading.hidden = true;
    player.dataset.playing = '';
    canvas.focus({ preventScroll: true });
    const fallback = landing.source === 'invalid' && requested.source !== 'level_select'
      ? 'That progress link was unavailable.' : '';
    const sound = soundAvailable ? '' : 'Sound is unavailable in this browser.';
    const saving = storage === 'tab' ? 'Progress is saved for this tab only.'
      : storage === 'link' ? 'Browser storage is unavailable. Keep this link to resume.' : '';
    notice.textContent = [fallback, sound, saving].filter(Boolean).join(' ');
  }
}

function showFailure(message) {
  setupObserver.disconnect();
  clearTimeout(setupTimer);
  loading.hidden = true;
  captionIcon.hidden = true;
  notice.textContent = message;
  recover.hidden = false;
}

function restartGame(state) {
  history.replaceState(state, '');
  location.reload();
}
recover.addEventListener('click', () => restartGame({ recoverLevelOne: true }));

if (requested.lives === 0) {
  progressSignals(landing);
  saveCheckpoint(requested.level, requested.lives);
  showFailure(`Game over on level ${requested.level}.`);
} else {
  setupTimer = setTimeout(() => showFailure('The emulator files did not finish loading.'), 120_000);
  const script = document.createElement('script');
  script.src = 'runtime/boxedwine.js';
  script.onerror = () => showFailure('The emulator could not load.');
  document.body.append(script);
}
