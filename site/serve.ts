/** Hands out the exported site on this computer, as Cloudflare would: pages without ".html", and the headers in `_headers`. Node only. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
/** Sent smaller. Cloudflare does so with these too, and not with the others. */
const ZIPPED = ['.html', '.css', '.js', '.json', '.txt', '.svg'];

export function serveSite(folder: string, port = 0): Promise<{ server: Server; address: string }> {
  const rules = readHeaders(readFileSync(join(folder, '_headers'), 'utf8'));
  const isFile = (path: string): boolean => existsSync(path) && statSync(path).isFile();
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url ?? '/', 'http://site').pathname);
    const at = join(folder, normalize(path));
    const [file, status] = path.endsWith('/') && isFile(join(at, 'index.html')) ? [join(at, 'index.html'), 200] : isFile(at) ? [at, 200] : isFile(`${at}.html`) ? [`${at}.html`, 200] : [nearest404(folder, path), 404];
    if (status === 404 && isFile(join(at, 'index.html'))) return void response.writeHead(307, { Location: `${path}/` }).end();
    if (file === undefined) return void response.writeHead(404).end();
    const type = extname(file);
    const headers: Record<string, string> = { 'Content-Type': TYPES[type] ?? 'application/octet-stream' };
    for (const { start, set } of rules) if (path.startsWith(start)) Object.assign(headers, set);
    let body: Buffer = readFileSync(file);
    if (ZIPPED.includes(type)) {
      body = gzipSync(body);
      headers['Content-Encoding'] = 'gzip';
    }
    response.writeHead(status, { ...headers, 'Content-Length': body.length }).end(body);
  });
  return new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => {
      const listening = server.address();
      done({ server, address: `http://127.0.0.1:${typeof listening === 'object' ? listening!.port : port}` });
    });
  });
}

function nearest404(folder: string, path: string): string | undefined {
  const parts = path.split('/').filter(Boolean);
  for (let n = parts.length; n >= 0; n--) {
    const file = join(folder, ...parts.slice(0, n), '404.html');
    if (existsSync(file)) return file;
  }
  return undefined;
}

function readHeaders(text: string): { start: string; set: Record<string, string> }[] {
  const rules: { start: string; set: Record<string, string> }[] = [];
  for (const line of text.split('\n').filter((l) => l.trim() !== '')) {
    if (!line.startsWith(' ')) rules.push({ start: line.replace(/\*$/, ''), set: {} });
    else {
      const [name, ...value] = line.trim().split(':');
      rules.at(-1)!.set[name!] = value.join(':').trim();
    }
  }
  return rules;
}
