import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';

function directory(path: string) {
  if (!lstatSync(path).isDirectory())
    throw Error('Use a private directory without symbolic links.');
}
function destination(root: string, kind: string) {
  directory(root);
  const parent = join(root, kind);
  if (!existsSync(parent)) mkdirSync(parent, { mode: 0o700 });
  directory(parent);
  return mkdtempSync(join(parent, 'snapshot-'));
}
function files(root: string) {
  directory(root);
  const names: string[] = [];
  function visit(name: string) {
    const stat = lstatSync(join(root, name));
    if (stat.isDirectory()) {
      for (const child of readdirSync(join(root, name))) visit(join(name, child));
    } else if (!stat.isFile() || stat.nlink !== 1) throw Error('Unexpected file type.');
    else if (!name.startsWith('d1/') || name.endsWith('.sqlite')) names.push(name);
  }
  for (const folder of ['d1', 'documents', 'photos', 'evidence']) {
    if (existsSync(join(root, folder))) visit(folder);
  }
  if (!names.some((n) => n.startsWith('d1/'))) throw Error('Missing local database.');
  return names.sort();
}
function manifest(root: string) {
  return JSON.stringify(
    files(root).map((name) => [
      name,
      createHash('sha256')
        .update(readFileSync(join(root, name)))
        .digest('hex'),
    ])
  );
}
// Stop the preview first so the database and its private files describe the same instant.
export async function snapshot(root: string) {
  const output = destination(root, 'backups');
  for (const name of files(root)) {
    const target = join(output, name);
    mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
    if (name.startsWith('d1/')) {
      const db = new DatabaseSync(join(root, name), { readOnly: true });
      try {
        await backup(db, target);
      } finally {
        db.close();
      }
    } else copyFileSync(join(root, name), target);
  }
  writeFileSync(join(output, 'manifest.json'), manifest(output), { flag: 'wx', mode: 0o600 });
  return output;
}
export function restore(root: string, source: string) {
  directory(source);
  const inventory = join(source, 'manifest.json');
  if (!lstatSync(inventory).isFile()) throw Error('Missing inventory.');
  const expected = readFileSync(inventory, 'utf8');
  if (manifest(source) !== expected) throw Error('Backup checksum mismatch.');
  const output = destination(root, 'restores');
  for (const name of files(source)) {
    const target = join(output, name);
    mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
    copyFileSync(join(source, name), target);
  }
  if (manifest(output) !== expected) throw Error('Restore checksum mismatch.');
  let orders: number | undefined, payments: number | undefined;
  for (const name of files(output).filter((n) => n.startsWith('d1/'))) {
    const db = new DatabaseSync(join(output, name), { readOnly: true });
    try {
      if (
        db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok' ||
        db.prepare('PRAGMA foreign_key_check').get()
      )
        throw Error('Invalid database.');
      if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='orders'").get()) {
        orders = Number(db.prepare('SELECT count(*) n FROM orders').get()?.n);
        payments = Number(db.prepare('SELECT count(*) n FROM payments').get()?.n);
      }
    } finally {
      db.close();
    }
  }
  if (orders === undefined) throw Error('No order database found.');
  return { output, orders, payments };
}
