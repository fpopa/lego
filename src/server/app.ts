/** Serves the app with one build file, on this computer only. Node only. */
import { basename, join, resolve } from 'node:path';
import { createServer, type Plugin, type ViteDevServer } from 'vite';
import { DATA_PATH, WAYS_PATH, type AppData } from '../app/data.ts';
import { waysIn } from '../checker/check.ts';
import { describeProblems, readBuild } from '../data/build-file.ts';
import { openShapes } from '../data/shapes.ts';
import { flattenBuild, type Build } from '../format/build.ts';
import type { Library } from '../ldraw/library.ts';
import { pack, renderModel, type PartShape } from '../render/model.ts';

const SOURCE = resolve(import.meta.dirname, '..');
const PACKAGES = resolve(SOURCE, '../node_modules');

export interface AppOptions {
  readonly file: string;
  readonly library: Library;
  /** The next free one is taken when it is in use. */
  readonly port?: number;
  readonly open?: boolean;
}

export async function startApp({ file, library, port = 5173, open = false }: AppOptions): Promise<ViteDevServer> {
  const server = await createServer({
    configFile: false,
    root: join(SOURCE, 'app'),
    cacheDir: join(PACKAGES, '.vite'),
    logLevel: 'warn',
    // Nothing outside these two folders is served: not the part library, not other build files.
    server: { host: '127.0.0.1', port, open, fs: { strict: true, allow: [SOURCE, PACKAGES] } },
    optimizeDeps: { include: ['three', 'three/addons/postprocessing/Pass.js', 'three/addons/controls/OrbitControls.js', 'zod'] },
    plugins: [buildData(resolve(file), library)],
  });
  return server.listen();
}

/** The build as `AppData`, read again on every request. The page reloads when the file changes. */
function buildData(file: string, library: Library): Plugin {
  const shapeOf = openShapes(library);
  return {
    name: 'build-data',
    configureServer(server) {
      server.watcher.add(file);
      server.watcher.on('change', (changed) => {
        if (resolve(changed) === file) server.ws.send({ type: 'full-reload' });
      });
      const answer = (path: string, type: string, make: (build: Build) => string | Uint8Array): void => {
        server.middlewares.use(path, (_request, response) => {
          const result = readBuild(file, library);
          response.setHeader('Cache-Control', 'no-store');
          if (!result.ok) response.statusCode = 422;
          response.setHeader('Content-Type', result.ok ? type : 'text/plain; charset=utf-8');
          response.end(result.ok ? make(result.build) : describeProblems(basename(file), result));
        });
      };
      answer(DATA_PATH, 'application/octet-stream', (build) => pack(appData(build, library, shapeOf)));
      let ways: { build: string; json: string } | undefined;
      answer(WAYS_PATH, 'application/json', (build) => {
        const text = JSON.stringify(build);
        if (ways?.build !== text) ways = { build: text, json: JSON.stringify(waysIn(build, library)) };
        return ways.json;
      });
    },
  };
}

export function appData(build: Build, library: Library, shapeOf: (part: string) => PartShape): AppData {
  const { parts, colors } = renderModel(flattenBuild(build), library, shapeOf);
  const infos = Object.keys(parts).map((id) => library.info(id));
  return {
    build,
    parts,
    colors,
    names: Object.fromEntries(infos.map(({ id, name }) => [id, name.replace(/\s+/g, ' ')])),
    authors: [...new Set(infos.flatMap(({ author }) => author ?? []))].sort((a, b) => a.localeCompare(b)),
  };
}
