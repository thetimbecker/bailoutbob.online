const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const gameDir = path.join(__dirname, '..', 'bailobob-aol');
const gameManifest = path.join(__dirname, '..', 'hosting', 'handoffs',
  '2026-12-02-aol-1.0-original.sha256');
const runtimeDir = path.join(__dirname, 'vendor', 'boxedwine');
const dist = path.join(__dirname, 'dist');
const runtimeHashes = {
  'browserfs.boxedwine.js': 'edfbf347e357e70ce4cbf22020c8df09a75375fda0b9204e860b87414b1f6995',
  'boxedwine-shell.js': '80636d53e9b5066a4b563d5ded0dfbe65bffcc7d8f6d0a4421254e8bf3958b3b',
  'boxedwine.js': 'd9fd38e0fe7b02fbf97ae5465d4b12bd9e8394827357730b4942ebdf9f3e171f',
  'boxedwine.wasm': '9151c1b4c9a7867feec456418b3a7a63005ed0fa5fd60746af2d55557e5fa4c2',
  'minWine31v6.zip': '9b35aeb8b81056916c6120ec4b38567d548d26b32e10aae1be1bf9603db341ad',
};
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

function readPinned(directory, name, expectedHash) {
  const bytes = fs.readFileSync(path.join(directory, name));
  if (digest(bytes) !== expectedHash) throw new Error(`Unexpected SHA-256 for ${name}`);
  return bytes;
}

const jszip = 'jszip.min.js';
readPinned(runtimeDir, jszip, '9e170a21bb67ccf7dcab122c726e72637105a45d893350afa9b7a38369a0c1fd');
const JSZip = require(path.join(runtimeDir, jszip));
const gameLines = fs.readFileSync(gameManifest, 'utf8').trimEnd().split(/\r?\n/);
const gameHashes = new Map();
for (const line of gameLines) {
  const entry = /^([a-f0-9]{64})  ([A-Z0-9]+\.[A-Z0-9]+)$/.exec(line);
  if (!entry || gameHashes.has(entry[2])) throw new Error(`Invalid AOL hash entry: ${line}`);
  gameHashes.set(entry[2], entry[1]);
}
if (gameHashes.size !== 26) throw new Error('Expected all 26 AOL files in the hash manifest.');

const fingerprints = {};
const archive = new JSZip();
for (const [name, hash] of gameHashes) {
  const bytes = readPinned(gameDir, name, hash);
  fingerprints[name] = hash;
  // This JSZip version writes local calendar fields into the ZIP timestamp.
  archive.file(name, new Uint8Array(bytes), { date: new Date(2000, 0, 1) });
}

const assets = new Map();
for (const [name, hash] of Object.entries(runtimeHashes)) {
  assets.set(`runtime/${name}`, readPinned(runtimeDir, name, hash));
}
assets.set('runtime/bailobob-aol.zip', archive.generate({ type: 'uint8array', compression: 'DEFLATE' }));
assets.set('favicon.ico', fs.readFileSync(path.join(__dirname, 'favicon.ico')));
assets.set('original-readme.txt', readPinned(gameDir, 'README.TXT', gameHashes.get('README.TXT')));
for (const name of ['index.html', 'credits.html', 'player.css', 'player.js', 'guest.mjs', 'progress.mjs']) {
  const source = fs.readFileSync(path.join(__dirname, name), 'utf8');
  assets.set(name, Buffer.from(source.replace(/\r\n/g, '\n')));
}
for (const [name, bytes] of assets) {
  fingerprints[name] = digest(bytes);
}
assets.set('build-hashes.json', JSON.stringify(fingerprints, null, 2) + '\n');

// Reject stale output rather than silently packaging it or deleting user files.
for (const directory of ['', 'runtime']) {
  const target = path.join(dist, directory);
  if (!fs.existsSync(target)) continue;
  if (!fs.lstatSync(target).isDirectory()) throw new Error(`Expected a build directory: ${target}`);
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    if (!directory && entry.name === 'runtime' && entry.isDirectory()) continue;
    const name = directory ? `${directory}/${entry.name}` : entry.name;
    if (!entry.isFile() || !assets.has(name)) throw new Error(`Unexpected build output: ${name}`);
  }
}
fs.mkdirSync(path.join(dist, 'runtime'), { recursive: true });
for (const [name, bytes] of assets) fs.writeFileSync(path.join(dist, name), bytes);
console.log(`Built local-only static output at ${dist} with ${gameHashes.size} recovered AOL files`);
