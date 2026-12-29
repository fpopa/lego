/** Prints what the library knows about parts: npm run part -- 3001 4085c */
import { openLibrary } from '../data/folder.ts';
import type { Connection } from '../ldraw/connections.ts';

const ids = process.argv.slice(2);
if (ids.length === 0) {
  console.error('Usage: npm run part -- <LDraw part id>...');
  process.exit(2);
}

const library = openLibrary();
for (const id of ids) {
  if (!library.hasPart(id)) {
    console.log(`${id}: LDraw has no such part`);
    process.exitCode = 1;
    continue;
  }
  const { name, movedTo } = library.info(id);
  const { bounds, triangleColors, windingKnown } = library.geometry(id);
  const connections = library.connections(id);
  const size = bounds.max.map((v, i) => round(v - bounds.min[i]!)).join(' x ');
  console.log(`${id}: ${name}${movedTo === undefined ? '' : ` (use ${movedTo})`}`);
  console.log(`  size ${size} LDU, from (${text(bounds.min)}) to (${text(bounds.max)})`);
  console.log(`  ${triangleColors.length} triangles${windingKnown ? '' : ', front sides not declared'}`);
  console.log(`  ${connections.length} connections${connections.length === 0 ? ' described' : ''}`);
  for (const c of connections) {
    const group = c.group === undefined ? '' : `, only with group "${c.group}"`;
    console.log(`    ${describe(c)} at (${text(c.position)}) along (${text(c.axis)})${group}`);
  }
}

function describe(c: Connection): string {
  switch (c.kind) {
    case 'cylinder': {
      const sections = c.sections.map((s) => `${s.flexible ? 'springy ' : ''}${s.shape} r${round(s.radius)} x ${round(s.length)}`);
      return `${c.gender} ${sections.join(' + ')}`;
    }
    case 'clip':
      return `clip r${round(c.radius)} x ${round(c.length)}`;
    case 'fingers':
      return `hinge fingers r${round(c.radius)}: ${c.fingers.map((f) => `${f.gender} ${round(f.width)}`).join(', ')}`;
    case 'generic':
      return `${c.gender} ${c.bounding.shape}${c.bounding.shape === 'sphere' ? ` r${round(c.bounding.radius)}` : ''}`;
  }
}

function round(v: number): number {
  return Math.round(v * 100) / 100 + 0;
}

function text(v: readonly number[]): string {
  return v.map(round).join(', ');
}
