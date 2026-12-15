import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import dotenv from 'dotenv';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
dotenv.config({ path: path.resolve(rootDir, '.env') });

const dataDir = path.resolve(rootDir, 'data/pgdata');
fs.mkdirSync(dataDir, { recursive: true });
const pgPort = Number(process.env.LOCAL_PG_PORT || 54329);

const db = new PGlite(dataDir);
await db.waitReady;

const pgServer = new PGLiteSocketServer({
  db,
  host: '127.0.0.1',
  port: pgPort,
  connectionQueueTimeout: 30000,
});
await pgServer.start();
console.log(`[1/3] PostgreSQL ready on 127.0.0.1:${pgPort}`);

const apiProc = spawn('node', ['apps/api/dist/main.js'], {
  cwd: rootDir,
  env: process.env,
  stdio: 'inherit',
});

async function waitForUrl(url, maxWaitMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

await waitForUrl('http://127.0.0.1:4000/api/v1/health');
console.log('[2/3] Backend API ready on http://127.0.0.1:4000 (Swagger: /api/docs)');

const webProc = spawn('npx.cmd', ['next', 'start', '-p', '3000'], {
  cwd: path.join(rootDir, 'apps/web'),
  env: process.env,
  stdio: 'inherit',
  shell: true,
});

await waitForUrl('http://127.0.0.1:3000/');
console.log('[3/3] Storefront & Admin live at http://localhost:3000');

const shutdown = async () => {
  apiProc.kill();
  webProc.kill();
  await pgServer.stop();
  await db.close();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
