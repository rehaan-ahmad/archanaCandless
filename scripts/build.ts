import { localConfig, bundleWorker } from './runtime';
import { buildSites } from './sites';
import { mkdirSync, writeFileSync } from 'node:fs';
localConfig();
if (process.argv.length > 2) throw Error('Local builds only');
await buildSites();
mkdirSync('apps/api/dist', { recursive: true });
writeFileSync('apps/api/dist/worker.js', await bundleWorker());
