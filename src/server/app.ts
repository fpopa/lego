/** Serves the app with one build file, on this computer only. Node only. */
import type { ServerResponse } from 'node:http';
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
  const answers = new BuildAnswers(library);
  return {
    name: 'build-data',
    // Called when the server closes.
    buildEnd: () => answers.stop(),
    configureServer(server) {
      server.watcher.add(file);
      server.watcher.on('change', (changed) => {
        if (resolve(changed) === file) server.ws.send({ type: 'full-reload' });
      });
      for (const path of [DATA_PATH, WAYS_PATH] as const) {
        server.middlewares.use(`/${path}`, async (_request, response) => {
          const result = readBuild(file, library);
          if (result.ok) await answers.send(response, path, result.build);
          else sendText(response, 422, describeProblems(basename(file), result));
        });
      }
    },
  };
}

/** What the page of a build asks for. */
export class BuildAnswers {
  readonly #library: Library;
  readonly #shapeOf: (part: string) => PartShape;
  readonly #ways = new Ways();

  constructor(library: Library) {
    this.#library = library;
    this.#shapeOf = openShapes(library);
  }

  async send(response: ServerResponse, path: typeof DATA_PATH | typeof WAYS_PATH, build: Build): Promise<void> {
    try {
      const [type, body] =
        path === DATA_PATH ? ['application/octet-stream', pack(appData(build, this.#library, this.#shapeOf))] : ['application/json', await this.#ways.of(build)];
      response.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': type }).end(body);
    } catch (error) {
      sendText(response, 500, (error as Error).message);
    }
  }

  stop(): void {
    this.#ways.stop();
  }
}

function sendText(response: ServerResponse, status: number, text: string): void {
  response.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' }).end(text);
}

export function appData(build: Build, library: Library, shapeOf: (part: string) => PartShape): AppData {
  const pieces = flattenBuild(build);
  const { parts, colors } = renderModel(pieces, library, shapeOf);
  const infos = [...new Set(pieces.map(({ part }) => part))].map((id) => library.info(id));
  return {
    build,
    parts,
    colors,
    names: Object.fromEntries(infos.map(({ id, name }) => [id, name.replace(/\s+/g, ' ')])),
    authors: [...new Set(infos.flatMap(({ author }) => author ?? []))].sort((a, b) => a.localeCompare(b)),
  };
}
