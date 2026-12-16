import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function runNodeScript(scriptRelPath, args = [], cwd = rootDir) {
  const fullScript = path.join(rootDir, scriptRelPath);
  if (!fs.existsSync(fullScript)) {
    throw new Error(`Missing build script binary: ${fullScript}`);
  }
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [fullScript, ...args], {
      cwd,
      env: {
        ...process.env,
        NODE_OPTIONS: process.env.NODE_OPTIONS || '--max-old-space-size=1536',
      },
      stdio: 'inherit',
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${scriptRelPath} ${args.join(' ')} exited with code ${code}`));
    });
  });
}

export function hasCompiledArtifacts() {
  return (
    fs.existsSync(path.join(rootDir, 'node_modules/.prisma/client/index.js')) &&
    fs.existsSync(path.join(rootDir, 'packages/db/dist/index.js')) &&
    fs.existsSync(path.join(rootDir, 'packages/shared/dist/index.js')) &&
    fs.existsSync(path.join(rootDir, 'apps/api/dist/main.js')) &&
    fs.existsSync(path.join(rootDir, 'apps/web/.next/BUILD_ID'))
  );
}

export async function buildAll() {
  console.log('[Tisuka Build] 1/4 Generating Prisma Client...');
  await runNodeScript('node_modules/prisma/build/index.js', [
    'generate',
    '--schema=packages/db/prisma/schema.prisma',
  ]);

  console.log('[Tisuka Build] 2/5 Building @gcp/db...');
  await runNodeScript('node_modules/typescript/bin/tsc', [
    '-p',
    'packages/db/tsconfig.build.json',
  ]);

  console.log('[Tisuka Build] 3/5 Building @gcp/shared...');
  await runNodeScript('node_modules/typescript/bin/tsc', [
    '-p',
    'packages/shared/tsconfig.json',
  ]);

  console.log('[Tisuka Build] 4/5 Building @gcp/api...');
  await runNodeScript(
    'node_modules/@nestjs/cli/bin/nest.js',
    ['build'],
    path.join(rootDir, 'apps/api'),
  );

  console.log('[Tisuka Build] 5/5 Building @gcp/web...');
  await runNodeScript(
    'node_modules/next/dist/bin/next',
    ['build'],
    path.join(rootDir, 'apps/web'),
  );

  console.log('[Tisuka Build] All artifacts built successfully.');
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCli) {
  const ifMissingOnly = process.argv.includes('--if-missing');
  if (ifMissingOnly && process.env.SKIP_POSTINSTALL_BUILD === '1') {
    console.log('[Tisuka Build] SKIP_POSTINSTALL_BUILD=1 set; skipping.');
    process.exit(0);
  }
  if (ifMissingOnly && process.env.NODE_ENV !== 'production' && hasCompiledArtifacts()) {
    console.log('[Tisuka Build] Compiled artifacts already exist; skipping postinstall build.');
    process.exit(0);
  }
  buildAll().catch((err) => {
    console.error('[Tisuka Build] Failed:', err);
    process.exit(1);
  });
}
