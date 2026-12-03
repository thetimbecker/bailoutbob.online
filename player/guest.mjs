const boardFile = '/root/files/BOARDS.BOB';
const restoreFile = '/root/files/START.BGM';
const recordSize = 464;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Wine's pinned desktop theme supplies these title bar and board frame colors.
// Locate the window even after the player drags it to a new position.
export function watchGameCanvas(canvas) {
  const getContext = canvas.getContext.bind(canvas);
  let graphics;
  let pixels;
  canvas.getContext = (kind, options) => {
    if (!['webgl', 'webgl2', 'experimental-webgl'].includes(kind)) return getContext(kind, options);
    graphics = getContext(kind, { ...options, preserveDrawingBuffer: true });
    return graphics;
  };

  return () => {
    if (!graphics || graphics.isContextLost()) return null;
    const { drawingBufferWidth: width, drawingBufferHeight: height } = graphics;
    if (pixels?.length !== width * height * 4) pixels = new Uint8Array(width * height * 4);
    graphics.readPixels(0, 0, width, height, graphics.RGBA, graphics.UNSIGNED_BYTE, pixels);
    const color = (x, y) => {
      const index = ((height - 1 - y) * width + x) * 4;
      return (pixels[index] << 16) | (pixels[index + 1] << 8) | pixels[index + 2];
    };

    for (let y = 0; y < height - 60; y += 1) {
      for (let x = 0; x < width - 475; x += 1) {
        if (color(x + 14, y + 42) !== 0x804040 || color(x + 117, y + 59) !== 0x800000
          || color(x + 418, y + 59) !== 0x800000 || color(x + 1, y + 1) !== 0xffffff) continue;
        const title = color(x + 8, y + 6);
        if (title === 0x0a246a || title === 0x808080) return { x, y, active: title === 0x0a246a };
      }
    }
    return null;
  };
}

async function waitForBoard(findBoard) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await pause(150);
    const board = findBoard();
    if (board) return board;
  }
  throw new Error('The game board did not appear.');
}

function sendKey(type, key, code, keyCode, modifiers = {}) {
  window.dispatchEvent(new KeyboardEvent(type, { key, code, keyCode, which: keyCode, ...modifiers }));
}

export async function guestKey(key, code, keyCode, modifiers) {
  sendKey('keydown', key, code, keyCode, modifiers);
  if (key.length === 1 && !modifiers?.altKey) {
    const charCode = key.charCodeAt(0);
    sendKey('keypress', key, code, charCode, { charCode });
  }
  await pause(75);
  sendKey('keyup', key, code, keyCode, modifiers);
  await pause(65);
}

async function restoreStart() {
  await guestKey('F3', 'F3', 114);
  // The native Restore Game dialog prepends D:\\ and supplies the .BGM extension.
  await pause(850);
  for (const letter of 'start') await guestKey(letter, `Key${letter.toUpperCase()}`, letter.toUpperCase().charCodeAt(0));
  await guestKey('Enter', 'Enter', 13);
}

async function selectComedicSounds() {
  sendKey('keydown', 'Alt', 'AltLeft', 18, { altKey: true });
  await guestKey('o', 'KeyO', 79, { altKey: true });
  sendKey('keyup', 'Alt', 'AltLeft', 18);
  await pause(250);
  await guestKey('ArrowDown', 'ArrowDown', 40);
  await guestKey('ArrowDown', 'ArrowDown', 40);
  await guestKey('Enter', 'Enter', 13);
}

async function centerWindow(canvas, { x, y }) {
  const targetX = Math.round((canvas.width - 490) / 2);
  const targetY = Math.round((canvas.height - 438) / 2);
  const xStart = x + 68;
  const yStart = y + 12;
  const rect = canvas.getBoundingClientRect();
  const send = (target, type, px, py, buttons) => target.dispatchEvent(new MouseEvent(type, {
    clientX: Math.ceil(rect.left) + px,
    clientY: Math.ceil(rect.top) + py,
    screenX: px,
    screenY: py,
    button: 0,
    buttons,
    bubbles: true,
    cancelable: true,
  }));

  send(canvas, 'mousemove', xStart, yStart, 0);
  await pause(75);
  send(canvas, 'mousedown', xStart, yStart, 1);
  await pause(75);
  for (let step = 1; step <= 6; step += 1) {
    send(canvas, 'mousemove', xStart + (targetX - x) * step / 6, yStart + (targetY - y) * step / 6, 1);
    await pause(75);
  }
  send(document, 'mouseup', targetX + 68, targetY + 12, 0);
  await pause(250);
}

export function observeGame({ canvas, fs, findBoard, startLevel, levels, onLevel, onFailure }) {
  if (startLevel !== 1) {
    const boards = fs.readFile(boardFile);
    const offset = (startLevel - 1) * recordSize;
    const record = boards.subarray(offset, offset + recordSize);
    if (record.length !== recordSize || record[0] !== 4 || record[2] !== startLevel || record[3] !== 0) {
      throw new Error('The requested board record is missing or invalid.');
    }
    // Stage the one fixture before Wine caches the contents of the D: drive.
    fs.writeFile(restoreFile, record);
  }

  let phase = 'booting';
  let generation = 0;
  let timeout = setTimeout(() => fail('The game did not start in time.'), 120_000);
  const originalRead = fs.read;

  function fail(message) {
    clearTimeout(timeout);
    phase = 'failed';
    onFailure(message);
  }

  async function finishSetup(level) {
    await selectComedicSounds();
    await waitForBoard(findBoard);
    if (phase === 'failed') return;
    clearTimeout(timeout);
    phase = 'playing';
    onLevel(level);
  }

  async function firstBoard() {
    const board = await waitForBoard(findBoard);
    if (phase === 'failed') return;
    await centerWindow(canvas, board);
    if (startLevel === 1) {
      await finishSetup(1);
      return;
    }
    phase = 'restoring';
    clearTimeout(timeout);
    timeout = setTimeout(() => fail('The game could not restore that level.'), 20_000);
    await restoreStart();
    // A slow guest can miss the first shortcut. Retry only with the main window active.
    await pause(1800);
    if (phase === 'restoring' && findBoard()?.active) await restoreStart();
  }

  fs.read = function (stream, buffer, offset) {
    const count = originalRead.apply(this, arguments);
    if (count !== recordSize || phase === 'failed') return count;
    const file = stream.path?.replace(/\/+/g, '/').toUpperCase();
    if (file !== boardFile.toUpperCase() && !/^\/ROOT\/FILES\/[^/]+\.BGM$/.test(file ?? '')) return count;
    const level = buffer[offset + 2] | (buffer[offset + 3] << 8);
    if (!Object.hasOwn(levels, level)) return count;

    if (phase === 'booting' && file === boardFile.toUpperCase() && level === 1) {
      phase = 'arranging';
      void firstBoard().catch((error) => fail(error.message));
    } else if (phase === 'restoring' && file === restoreFile.toUpperCase() && level === startLevel) {
      phase = 'arranging';
      void pause(350).then(() => finishSetup(level)).catch((error) => fail(error.message));
    } else if (phase === 'playing') {
      const readId = ++generation;
      void pause(250).then(() => waitForBoard(findBoard)).then(() => {
        if (readId === generation) onLevel(level);
      }).catch(() => {});
    }
    return count;
  };
}
