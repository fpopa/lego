/** The server that all pages share: Vite, on this computer only. Node only. */
import { join, resolve } from 'node:path';
import { createServer, type Plugin, type ViteDevServer } from 'vite';

const SOURCE = resolve(import.meta.dirname, '..');
const PACKAGES = resolve(SOURCE, '../node_modules');

export interface ServeOptions {
  /** The next free one is taken when it is in use. */
  readonly port?: number;
  readonly open?: boolean;
}

export async function serve(pages: Plugin, { port = 5173, open = false }: ServeOptions): Promise<ViteDevServer> {
  const server = await createServer({
    configFile: false,
    root: join(SOURCE, 'app'),
    cacheDir: join(PACKAGES, '.vite'),
    logLevel: 'warn',
    // Nothing outside these two folders is served: not the part library, not other build files.
    server: { host: '127.0.0.1', port, open, fs: { strict: true, allow: [SOURCE, PACKAGES] } },
    optimizeDeps: { include: ['three', 'three/addons/postprocessing/Pass.js', 'three/addons/controls/OrbitControls.js', 'zod'] },
    plugins: [pages],
  });
  return server.listen();
}
