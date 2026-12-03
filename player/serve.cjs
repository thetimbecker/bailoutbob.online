const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, 'dist');
const port = Number(process.env.BAIL_OUT_BOB_PORT || 8765);
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.wasm': 'application/wasm', '.zip': 'application/zip',
  '.ico': 'image/vnd.microsoft.icon', '.txt': 'text/plain; charset=windows-1252',
};

if (!fs.existsSync(path.join(root, 'index.html'))) throw new Error('Run node player/build.cjs first.');
http.createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  try {
    const url = new URL(request.url, 'http://localhost');
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const type = types[path.extname(name)];
    if (!type || !/^(?:runtime\/)?[a-z0-9][a-z0-9.-]*$/i.test(name)) {
      response.writeHead(404).end();
      return;
    }
    const bytes = await fs.promises.readFile(path.join(root, name));
    response.writeHead(200, {
      'Content-Type': type, 'Content-Length': bytes.length, 'Cache-Control': 'no-store',
    }).end(request.method === 'HEAD' ? undefined : bytes);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/?v=1&level=1`));
