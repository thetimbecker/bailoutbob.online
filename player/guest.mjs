const boardFile = '/root/files/BOARDS.BOB';
const recordSize = 464;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// The pinned guest renders the Lives counter with these 8-by-12 bitmap glyphs.
const lifeGlyphs = [
  [24, 30, 24, 24, 24, 24, 24, 24, 24, 24, 24, 24],
  [60, 102, 195, 195, 192, 96, 48, 24, 12, 6, 3, 255],
  [60, 102, 195, 195, 96, 60, 96, 192, 195, 195, 102, 60],
  [112, 112, 120, 120, 108, 108, 102, 102, 99, 255, 96, 96],
];
// Nine rows from "That was your last chance" in the native game-over dialog.
const gameOverGlyph = [1662, 1560, 1560, 15896, 28184, 26136, 26136, 26136, 26136];

function inkRow(color, x, y, width) {
  let bits = 0;
  for (let bit = 0; bit < width; bit += 1) {
    if (color(x + bit, y) === 0) bits |= 1 << bit;
  }
  return bits;
}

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

  function readFrame() {
    if (!graphics || graphics.isContextLost()) return null;
    const { drawingBufferWidth: width, drawingBufferHeight: height } = graphics;
    if (pixels?.length !== width * height * 4) pixels = new Uint8Array(width * height * 4);
    graphics.readPixels(0, 0, width, height, graphics.RGBA, graphics.UNSIGNED_BYTE, pixels);
    const color = (x, y) => {
      const index = ((height - 1 - y) * width + x) * 4;
      return (pixels[index] << 16) | (pixels[index + 1] << 8) | pixels[index + 2];
    };

    return { color, width, height };
  }

  function findBoard() {
    const frame = readFrame();
    if (!frame) return null;
    const { color, width, height } = frame;
    for (let y = 0; y < height - 60; y += 1) {
      for (let x = 0; x < width - 475; x += 1) {
        if (color(x + 14, y + 42) !== 0x804040 || color(x + 117, y + 59) !== 0x800000
          || color(x + 418, y + 59) !== 0x800000 || color(x + 1, y + 1) !== 0xffffff) continue;
        const title = color(x + 8, y + 6);
        if (title === 0x0a246a || title === 0x808080) return { x, y, active: title === 0x0a246a };
      }
    }
    return null;
  }

  const hud = new Uint8Array(8 * 12 * 4);
  function readLives({ x, y }) {
    x += 52;
    y += 296;
    if (!graphics || graphics.isContextLost() || x < 0 || y < 0
      || x + 8 > graphics.drawingBufferWidth || y + 12 > graphics.drawingBufferHeight) return null;
    graphics.readPixels(x, graphics.drawingBufferHeight - y - 12, 8, 12, graphics.RGBA, graphics.UNSIGNED_BYTE, hud);
    const color = (column, row) => {
      const index = ((11 - row) * 8 + column) * 4;
      return (hud[index] << 16) | (hud[index + 1] << 8) | hud[index + 2];
    };
    const rows = lifeGlyphs[0].map((_, row) => inkRow(color, 0, row, 8));
    const match = lifeGlyphs.findIndex((glyph) => glyph.every((bits, row) => bits === rows[row]));
    return match === -1 ? null : match + 1;
  }

  function gameOverVisible() {
    const frame = readFrame();
    if (!frame) return false;
    const { color, width, height } = frame;
    for (let y = 2; y < height - gameOverGlyph.length; y += 1) {
      for (let x = 0; x < width - 16; x += 1) {
        if (color(x, y) !== 0xffffff || color(x + 1, y) !== 0 || color(x + 1, y - 2) !== 0xffffff) continue;
        if (gameOverGlyph.every((bits, row) => inkRow(color, x, y + row, 16) === bits)) return true;
      }
    }
    return false;
  }

  // Match the menu frame and read the background of each command at its far edge.
  function readMenu({ x, y }, kind) {
    const left = kind === 'file' ? 4 : 86;
    const width = kind === 'file' ? 125 : 112;
    const height = kind === 'file' ? 92 : 83;
    const top = y + 42;
    x += left;
    if (!graphics || graphics.isContextLost() || x < 0 || top < 0
      || x + width > graphics.drawingBufferWidth || top + height > graphics.drawingBufferHeight) return null;
    const region = new Uint8Array(width * height * 4);
    graphics.readPixels(x, graphics.drawingBufferHeight - top - height, width, height,
      graphics.RGBA, graphics.UNSIGNED_BYTE, region);
    const color = (column, row) => {
      const index = ((height - 1 - row) * width + column) * 4;
      return (region[index] << 16) | (region[index + 1] << 8) | region[index + 2];
    };
    const edge = color(width - 2, height - 8);
    const helpBackground = kind === 'help' && color(97, 2) === 0xd4d0c8;
    if (color(2, 1) !== 0xffffff || (!helpBackground && edge !== 0x808080 && edge !== 0x404040)) return null;
    const rows = kind === 'file' ? [['new', 13], ['save', 39], ['restore', 55], ['exit', 80]]
      : [['contents', 13], ['play', 29], ['commands', 45], ['about', 72]];
    return { selected: rows.find(([, row]) => color(width - 12, row) === 0x0a246a)?.[0] };
  }

  const captionPixel = new Uint8Array(4);
  function readCaption({ x, y }) {
    if (!graphics || graphics.isContextLost()) return null;
    graphics.readPixels(x + 4, graphics.drawingBufferHeight - y - 6, 1, 1,
      graphics.RGBA, graphics.UNSIGNED_BYTE, captionPixel);
    const color = (captionPixel[0] << 16) | (captionPixel[1] << 8) | captionPixel[2];
    return color === 0x0a246a ? '#0a246a' : color === 0x808080 ? '#808080' : null;
  }

  return { findBoard, readLives, gameOverVisible, readMenu, readCaption };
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

export async function guestFileCommand(command, name) {
  const key = command === 'save' ? 'F2' : 'F3';
  await guestKey(key, key, command === 'save' ? 113 : 114);
  // Give Wine time to mount and focus the native filename field. It prepends
  // D:\\ and supplies the .BGM extension.
  await pause(1500);
  for (const character of name.toLowerCase()) {
    const upper = character.toUpperCase();
    const punctuation = { '.': ['Period', 190], '-': ['Minus', 189], '_': ['Minus', 189], ' ': ['Space', 32] }[character];
    const code = /^[a-z]$/.test(character) ? `Key${upper}` : /^[0-9]$/.test(character) ? `Digit${character}` : '';
    await guestKey(character, punctuation?.[0] ?? code, punctuation?.[1] ?? upper.charCodeAt(0),
      character === '_' ? { shiftKey: true } : undefined);
  }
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

async function dragWindow(canvas, { x, y }, targetX, targetY, steps) {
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
  for (let step = 1; step <= steps; step += 1) {
    send(canvas, 'mousemove', xStart + (targetX - x) * step / steps, yStart + (targetY - y) * step / steps, 1);
    await pause(75);
  }
  send(document, 'mouseup', targetX + 68, targetY + 12, 0);
  await pause(250);
}

async function centerWindow(canvas, board, findBoard) {
  const x = Math.round((canvas.width - 490) / 2);
  const y = Math.round((canvas.height - 438) / 2);
  if (board.x === x && board.y === y) return;
  // One move engages Wine's window drag before the final move positions it.
  await dragWindow(canvas, board, x, y, 2);
  const centered = findBoard();
  if (centered?.x === x && centered.y === y) return;
  // Retain the slower drag for guests that miss an event during startup.
  await dragWindow(canvas, centered ?? board, x, y, 6);
}

export function observeGame({ canvas, fs, screen, startLevel, startLives, levels, onProgress, onFailure }) {
  const { findBoard, readLives, gameOverVisible } = screen;
  const needsRestore = startLevel !== 1 || startLives !== 4;
  let restoreName;
  let restoreFile;
  if (needsRestore) {
    const boards = fs.readFile(boardFile);
    const offset = (startLevel - 1) * recordSize;
    const record = boards.slice(offset, offset + recordSize);
    if (record.length !== recordSize || record[0] !== 4 || record[2] !== startLevel || record[3] !== 0) {
      throw new Error('The requested board record is missing or invalid.');
    }
    // Pick a free filename before Wine mounts the D: drive. User saves may have any name.
    const existing = new Set(fs.readdir('/root/files').map((name) => name.toUpperCase()));
    restoreName = 'START';
    for (let index = 0; existing.has(`${restoreName}.BGM`); index += 1) {
      restoreName = `BOB${index.toString(36).toUpperCase().padStart(4, '0')}`;
    }
    restoreFile = `/root/files/${restoreName}.BGM`;
    record[0] = startLives;
    fs.writeFile(restoreFile, record);
  }

  let phase = 'booting';
  let generation = 0;
  let currentLevel;
  let currentLives;
  let board;
  let timeout = setTimeout(() => fail('The game did not start in time.'), 120_000);
  const originalRead = fs.read;

  function fail(message) {
    clearTimeout(timeout);
    phase = 'failed';
    onFailure(message);
  }

  async function finishSetup(level) {
    await selectComedicSounds();
    board = await waitForBoard(findBoard);
    for (let attempt = 0; attempt < 30 && readLives(board) !== startLives; attempt += 1) await pause(125);
    if (phase === 'failed') return;
    if (readLives(board) !== startLives) throw new Error('The game could not restore the saved lives.');
    clearTimeout(timeout);
    phase = 'playing';
    publish(level, startLives, board);
  }

  function publish(level, lives, visibleBoard, nativeBoard = false) {
    if (currentLevel === level && currentLives === lives) return;
    currentLevel = level;
    currentLives = lives;
    onProgress(level, lives, visibleBoard, nativeBoard);
  }

  // Nonterminal losses reread the board. The terminal loss opens a dialog
  // directly, so only check for that dialog when the last life is in play.
  function checkLastLife() {
    if (phase !== 'playing' || currentLives !== 1 || document.hidden) return;
    if (gameOverVisible()) publish(currentLevel, 0, board);
  }
  setInterval(checkLastLife, 1000);

  async function firstBoard() {
    const board = await waitForBoard(findBoard);
    if (phase === 'failed') return;
    await centerWindow(canvas, board, findBoard);
    if (!needsRestore) {
      await finishSetup(1);
      return;
    }
    phase = 'restoring';
    clearTimeout(timeout);
    timeout = setTimeout(() => fail('The game could not restore that level.'), 20_000);
    await guestFileCommand('restore', restoreName);
    // A slow guest can miss the shortcut or the filename entry.
    await pause(1800);
    if (phase !== 'restoring') return;
    if (!findBoard()?.active) {
      await guestKey('Escape', 'Escape', 27);
      await pause(250);
    }
    if (phase === 'restoring' && findBoard()?.active) await guestFileCommand('restore', restoreName);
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
      void pause(350).then(() => {
        fs.unlink(restoreFile);
        return finishSetup(level);
      }).catch((error) => fail(error.message));
    } else if (phase === 'playing') {
      const readId = ++generation;
      void (async () => {
        // Wait for the guest to draw the newly read record and its actual lives.
        await pause(250);
        const visibleBoard = findBoard();
        if (!visibleBoard) return;
        for (let attempt = 0; attempt < 24 && readId === generation; attempt += 1) {
          const lives = readLives(visibleBoard);
          if (lives !== null && (level !== currentLevel || lives !== currentLives)) {
            board = visibleBoard;
            publish(level, lives, board, file === boardFile.toUpperCase());
            return;
          }
          await pause(125);
        }
      })().catch(() => {});
    }
    return count;
  };
}
