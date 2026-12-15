import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnv = path.resolve(__dirname, '../../../.env');
if (fs.existsSync(rootEnv)) {
  dotenv.config({ path: rootEnv });
}

const isWin = process.platform === 'win32';
const bin = isWin ? 'npx.cmd' : 'npx';
const res = spawnSync(bin, ['tsx', 'prisma/seed.ts'], {
  stdio: 'inherit',
  env: process.env,
  shell: isWin,
});
process.exit(res.status ?? 1);
