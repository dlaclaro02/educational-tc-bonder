import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { buildOffline } from './build-offline.mjs';

const port = Number(process.argv[2] ?? 8000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('Provide a port between 1 and 65535');
}
const index = await buildOffline();
const routes = new Map([
  ['/', [index, 'text/html; charset=utf-8']],
  ['/index.html', [index, 'text/html; charset=utf-8']],
  ['/three.min.js', [new URL('three.min.js', index), 'text/javascript; charset=utf-8']],
  ['/THREE-LICENSE.txt', [new URL('THREE-LICENSE.txt', index), 'text/plain; charset=utf-8']]
]);
createServer(async (request, response) => {
  const route = routes.get(request.url?.split('?')[0]);
  if (!route || !['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const bytes = await readFile(route[0]);
    response.writeHead(200, { 'Content-Type': route[1], 'Content-Length': bytes.length });
    response.end(request.method === 'HEAD' ? undefined : bytes);
  } catch (error) {
    console.error(error);
    response.writeHead(500).end();
  }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port));
