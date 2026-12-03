const savePrefix = 'bailoutbob-save-v1:';
const guestDirectory = '/root/files/';
const recordSize = 464;

function saveName(path) {
  const normalized = path?.replace(/\/+/g, '/');
  if (!normalized?.toLowerCase().startsWith(guestDirectory)) return null;
  const name = normalized.slice(guestDirectory.length);
  return /^[^/\\:*?"<>|\x00-\x1f]{1,64}\.bgm$/i.test(name) ? name : null;
}

function isSave(bytes) {
  return bytes.length === recordSize && bytes[0] >= 1 && bytes[0] <= 4 && bytes[1] === 0
    && bytes[2] >= 1 && bytes[2] <= 30 && bytes[3] === 0;
}

export function mountSavedGames(fs) {
  const read = fs.read;
  let storage;
  try {
    storage = window.localStorage;
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key?.startsWith(savePrefix)) continue;
      const name = key.slice(savePrefix.length);
      if (!saveName(guestDirectory + name)) continue;
      try {
        const bytes = Uint8Array.from(atob(storage.getItem(key)), (character) => character.charCodeAt(0));
        if (isSave(bytes)) fs.writeFile(guestDirectory + name, bytes);
      } catch { /* An invalid save does not affect the rest of the library. */ }
    }
  } catch { /* A browser can deny storage entirely. The guest still saves to memory. */ }

  return (onSave) => {
    const written = new WeakSet();
    const write = fs.write;
    const close = fs.close;
    const unlink = fs.unlink;
    fs.write = function (stream) {
      const count = write.apply(this, arguments);
      if (count > 0 && saveName(stream.path)) written.add(stream);
      return count;
    };
    fs.close = function (stream) {
      const name = written.delete(stream) ? saveName(stream.path) : null;
      const result = close.apply(this, arguments);
      if (!name) return result;
      let persistent = false;
      try {
        const path = guestDirectory + name;
        if (storage && fs.stat(path).size === recordSize) {
          const saved = fs.open(path, 'r');
          const bytes = new Uint8Array(recordSize);
          try {
            if (read.call(fs, saved, bytes, 0, recordSize, 0) === recordSize && isSave(bytes)) {
              storage.setItem(savePrefix + name, btoa(String.fromCharCode(...bytes)));
              persistent = true;
            }
          } finally { close.call(fs, saved); }
        }
      } catch { /* Preserve the native in-memory save if browser storage fails. */ }
      onSave(name, persistent);
      return result;
    };
    fs.unlink = function (path) {
      const result = unlink.apply(this, arguments);
      const name = saveName(path);
      if (name) {
        try { storage?.removeItem(savePrefix + name); } catch { /* Storage may be disabled. */ }
      }
      return result;
    };
  };
}
