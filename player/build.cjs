const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const JSZip = require('./vendor/boxedwine/jszip.min.js');

const gameDir = path.join(__dirname, '..', 'bailobob-aol');
const runtimeDir = path.join(__dirname, 'vendor', 'boxedwine');
const dist = path.join(__dirname, 'dist');
const runtime = ['browserfs.boxedwine.js', 'boxedwine-shell.js', 'boxedwine.js',
  'boxedwine.wasm', 'minWine31v6.zip'];
const files = [
  'BAILOBOB.EXE', 'BAILOBOB.HLP', 'BOARDS.BOB', 'CMDIALOG.VBX', 'README.TXT',
  'THREED.VBX', 'VBRUN300.DLL', 'Z3DOHS.WAV', 'ZBBLAF.WAV', 'ZBELL.WAV',
  'ZDOOR.WAV', 'ZEXIT.WAV', 'ZEXPL.WAV', 'ZFALLIN.WAV', 'ZFASC.WAV',
  'ZFLING.WAV', 'ZHAPJOY.WAV', 'ZHOLE.WAV', 'ZIDIOT.WAV', 'ZNYUK.WAV',
  'ZOKLY.WAV', 'ZREDAL.WAV', 'ZSHALL.WAV', 'ZSTDR.WAV', 'ZVIOL.WAV', 'ZWARND.WAV',
];
const expected = {
  'BAILOBOB.EXE': 'a5eab8227bbe3e55b5b683367d886efb444210fb866c73e5dd3f846b87f05a4a',
  'BOARDS.BOB': 'c816537855e7a80633f68f2f000bdd1e1c113b936777b6bdf6f13bbef8f8cca0',
};
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const fingerprints = {};
const archive = new JSZip();
for (const name of files) {
  const bytes = fs.readFileSync(path.join(gameDir, name));
  const hash = digest(bytes);
  if (expected[name] && expected[name] !== hash) throw new Error(`Unexpected AOL file: ${name}`);
  fingerprints[name] = hash;
  archive.file(name, new Uint8Array(bytes), { date: new Date(2000, 0, 1) });
}
const assets = new Map();
for (const name of runtime) assets.set(name, fs.readFileSync(path.join(runtimeDir, name)));
assets.set('bailobob-aol.zip', archive.generate({ type: 'uint8array', compression: 'DEFLATE' }));
fs.mkdirSync(path.join(dist, 'runtime'), { recursive: true });
for (const [name, bytes] of assets) {
  fs.writeFileSync(path.join(dist, 'runtime', name), bytes);
  fingerprints[`runtime/${name}`] = digest(bytes);
}
for (const name of ['index.html', 'favicon.ico', 'player.css', 'player.js', 'guest.mjs', 'progress.mjs']) {
  fs.copyFileSync(path.join(__dirname, name), path.join(dist, name));
}
fs.writeFileSync(path.join(dist, 'build-hashes.json'), JSON.stringify(fingerprints, null, 2) + '\n');
console.log(`Built ${dist} with ${files.length} recovered AOL files`);
