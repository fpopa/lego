/** Counts what the shadow library describes, over every LDraw part: npm run survey (about half a minute) */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { dataFolder, openLibrary } from '../data/folder.ts';
import type { Connection } from '../ldraw/connections.ts';

const library = openLibrary();
const ids = readdirSync(join(dataFolder(), 'ldraw', 'parts'))
  .filter((f) => f.endsWith('.dat'))
  .map((f) => f.slice(0, -4));

const kinds = new Map<string, number>();
const groups = new Set<string>();
const shapes = new Map<string, Set<string>>();
let parts = 0;
let described = 0;

for (const id of ids) {
  // Names starting with these are moved ids, pieces of assemblies, aliases and colored shortcuts.
  if (/^[~=_|]/.test(library.info(id).name)) continue;
  parts++;
  const connections = library.connections(id);
  if (connections.length > 0) described++;
  for (const c of connections) {
    kinds.set(c.kind, (kinds.get(c.kind) ?? 0) + 1);
    if (c.group !== undefined) groups.add(c.group);
    const shape = shapeOf(c);
    if (!shapes.has(shape)) shapes.set(shape, new Set());
    shapes.get(shape)!.add(id);
  }
}

console.log(`${ids.length} files, ${parts} real parts, ${described} with connections (${Math.round((100 * described) / parts)}%)`);
console.log(`Kinds: ${[...kinds].map(([k, n]) => `${k} ${n}`).join(', ')}`);
console.log(`${groups.size} groups, ${shapes.size} distinct shapes. The most common, by number of parts:`);
for (const [shape, of] of [...shapes].sort((a, b) => b[1].size - a[1].size).slice(0, 25)) {
  console.log(`  ${String(of.size).padStart(6)}  ${shape}  (such as ${[...of][0]})`);
}

/** Cross-section only: a tall brick's hole and a plate's are the same shape. */
function shapeOf(c: Connection): string {
  const group = c.group === undefined ? '' : ` [${c.group}]`;
  switch (c.kind) {
    case 'cylinder':
      return `${c.gender} ${c.sections.map((s) => `${s.shape} r${s.radius}${s.flexible ? ' springy' : ''}`).join(' + ')}${group}`;
    case 'clip':
      return `clip r${c.radius}${group}`;
    case 'fingers':
      return `fingers r${c.radius}${group}`;
    case 'generic':
      return `${c.gender} ${c.bounding.shape}${c.bounding.shape === 'sphere' ? ` r${c.bounding.radius}` : ''}${group}`;
  }
}
