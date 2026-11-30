import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { staticHeaders } from './static-headers.mjs';

export function createPreviewServer(root) {
  return createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    if (relative.split(/[\\/]/).some((part) => part.startsWith('.'))) {
      response.writeHead(404).end('Not found'); return;
    }
    const path = resolve(root, extname(relative) ? relative : `${relative}.html`);
    if (!path.startsWith(resolve(root) + sep)) {
      response.writeHead(404).end('Not found'); return;
    }
    const data = await readFile(path);
    response.writeHead(200, { ...staticHeaders(pathname === '/' ? '/index.html' : pathname), 'Content-Length': data.length }).end(data);
  } catch {
    response.writeHead(404).end('Not found');
  }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = fileURLToPath(new URL('../dist/', import.meta.url));
  const port = Number(process.env.PORT || 4173);
  await stat(join(root, 'index.html'));
  createPreviewServer(root).listen(port, '127.0.0.1', () => console.log(`Preview: http://127.0.0.1:${port}`));
}
