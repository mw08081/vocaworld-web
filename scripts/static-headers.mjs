import { extname } from 'node:path';

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.wasm': 'application/wasm',
  '.data': 'application/octet-stream', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf'
};

export function staticHeaders(pathname) {
  const gzip = pathname.endsWith('.gz');
  const uncompressed = gzip ? pathname.slice(0, -3) : pathname;
  const headers = { 'Content-Type': types[extname(uncompressed) || '.html'] || 'application/octet-stream' };
  if (gzip) headers['Content-Encoding'] = 'gzip';
  if (/^\/game\/Build\/[a-f0-9]{32}\.(?:data|wasm|framework\.js)\.gz$/i.test(pathname)) {
    headers['Cache-Control'] = 'public, max-age=31536000, immutable';
  } else if (pathname === '/play' || pathname === '/play.html' || pathname.startsWith('/game/')) {
    headers['Cache-Control'] = 'no-cache';
  }
  return headers;
}
