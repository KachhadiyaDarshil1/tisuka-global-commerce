import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import dotenv from 'dotenv';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const dataDir = path.resolve(__dirname, '../data/pgdata');
fs.mkdirSync(dataDir, { recursive: true });

const port = Number(process.env.LOCAL_PG_PORT || 54329);
const db = new PGlite(dataDir);
await db.waitReady;

const server = new PGLiteSocketServer({
  db,
  host: '127.0.0.1',
  port,
  connectionQueueTimeout: 30000,
});

await server.start();
console.log(`Test PostgreSQL server listening on 127.0.0.1:${port}`);

const exitCode = await new Promise((resolve) => {
  const child = spawn('npx', ['vitest', 'run'], {
    cwd: path.resolve(__dirname, '../apps/api'),
    stdio: 'inherit',
    env: process.env,
    shell: true,
  });
  child.on('close', (code) => resolve(code ?? 1));
});

await server.stop();
await db.close();
process.exit(exitCode);
