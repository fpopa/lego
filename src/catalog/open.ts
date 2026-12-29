/** Opens the downloaded catalog of sets. Node only. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { dataFolder } from '../data/folder.ts';

/** The layout of rb.db this code was written for. */
export const SCHEMA_VERSION = '10';

export function catalogPath(folder = dataFolder()): string {
  return join(folder, 'rb.db');
}

export function openCatalog(path = catalogPath()): DatabaseSync {
  if (!existsSync(path)) {
    throw new Error(`No set catalog at ${path}. Run "npm run data:sets" first (or set BRICK_DATA_DIR).`);
  }
  return new DatabaseSync(path, { readOnly: true });
}

/** A fact the catalog states about itself: "schema_version" or "data_timestamp". */
export function catalogFact(db: DatabaseSync, key: string): string | undefined {
  return db.prepare('SELECT value FROM rb_db_lov WHERE key = ?').get(key)?.['value'] as string | undefined;
}

/** The day the catalog's data was taken, such as "2026-12-29". */
export function catalogDate(db: DatabaseSync): string {
  return new Date(Number(catalogFact(db, 'data_timestamp')) * 1000).toISOString().slice(0, 10);
}
