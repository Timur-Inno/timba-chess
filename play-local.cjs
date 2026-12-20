const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');

const host = '127.0.0.1';
const port = Number(process.env.QUIET_SQUARE_PORT || 8765);

createServer(async (request, response) => {
  const pathname = (request.url || '/').split('?')[0];
  let file, contentType;
  if (pathname === '/' || pathname === '/Play%20chess.html') {
    file = 'Play chess.html';
    contentType = 'text/html; charset=utf-8';
  } else if (/^\/pieces\/[wb][KQRBNP]\.svg$/.test(pathname)) {
    file = pathname.slice(1);
    contentType = 'image/svg+xml';
  } else if (/^\/engine\/stockfish-19-lite-single\.(js|wasm)$/.test(pathname)) {
    file = pathname.slice(1);
    contentType = file.endsWith('.wasm') ? 'application/wasm' : 'text/javascript; charset=utf-8';
  } else if (pathname === '/review.js' || pathname === '/position.js') {
    file = pathname.slice(1);
    contentType = 'text/javascript; charset=utf-8';
  } else {
    response.writeHead(404).end();
    return;
  }

  try {
    const body = await readFile(join(__dirname, file));
    response.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
    response.end(body);
  } catch (error) {
    console.error(error.message);
    response.writeHead(500).end('Could not open the game.');
  }
}).listen(port, host, () => console.log(`Timba Chess: http://${host}:${port}/`));
