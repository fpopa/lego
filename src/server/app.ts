/** Serves the app with one build file, on this computer only. Node only. */
import { basename, resolve } from 'node:path';
import type { Plugin, ViteDevServer } from 'vite';
import { DATA_PATH, WAYS_PATH, type AppData } from '../app/data.ts';
import { describeProblems, readBuild } from '../data/build-file.ts';
import { openShapes } from '../data/shapes.ts';
import { flattenBuild, type Build } from '../format/build.ts';
import type { Library } from '../ldraw/library.ts';
import { pack, renderModel, type PartShape } from '../render/model.ts';
import { serve, type ServeOptions } from './serve.ts';
import { Ways } from './ways.ts';

export interface AppOptions extends ServeOptions {
  readonly file: string;
  readonly library: Library;
}

export function startApp({ file, library, ...options }: AppOptions): Promise<ViteDevServer> {
  return serve(buildData(resolve(file), library), options);
}

/** The build as `AppData`, read again on every request. The page reloads when the file changes. */
function buildData(file: string, library: Library): Plugin {
  const shapeOf = openShapes(library);
  const ways = new Ways();
  return {
    name: 'build-data',
    // Called when the server closes.
    buildEnd: () => ways.stop(),
    configureServer(server) {
      server.watcher.add(file);
      server.watcher.on('change', (changed) => {
        if (resolve(changed) === file) server.ws.send({ type: 'full-reload' });
      });
      const answer = (path: string, type: string, make: (build: Build) => Promise<string> | Uint8Array): void => {
        server.middlewares.use(path, async (_request, response) => {
          const reply = (status: number, kind: string, body: string | Uint8Array): void => {
            response.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Type': kind }).end(body);
          };
          const result = readBuild(file, library);
          if (!result.ok) return reply(422, 'text/plain; charset=utf-8', describeProblems(basename(file), result));
          try {
            reply(200, type, await make(result.build));
          } catch (error) {
            reply(500, 'text/plain; charset=utf-8', (error as Error).message);
          }
        });
      };
      answer(DATA_PATH, 'application/octet-stream', (build) => pack(appData(build, library, shapeOf)));
      answer(WAYS_PATH, 'application/json', (build) => ways.of(build));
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
