import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnv = path.resolve(__dirname, '../../../.env');
dotenv.config({ path: rootEnv });

const args = process.argv.slice(2);
const isWin = process.platform === 'win32';
const bin = isWin ? 'npx.cmd' : 'npx';
const res = spawnSync(bin, ['prisma', ...args, '--schema=prisma/schema.prisma'], {
  stdio: 'inherit',
  env: process.env,
  shell: isWin,
});
process.exit(res.status ?? 1);
