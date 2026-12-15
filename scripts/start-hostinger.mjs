import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const envPath = path.resolve(rootDir, '.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const publicPort = Number(process.env.PORT || 3000);
const apiPort = publicPort === 4000 ? 4001 : Number(process.env.API_PORT || 4000);
const webPort = publicPort === 3001 ? 3002 : 3001;
const internalApiUrl = `http://127.0.0.1:${apiPort}/api/v1`;

const sharedEnv = {
  ...process.env,
  API_PORT: String(apiPort),
  INTERNAL_API_URL: internalApiUrl,
};

let apiProc = null;
let webProc = null;
let apiReady = false;
let webReady = false;
let bootingState = 'STARTING';

function runCommandAsync(cmd, args, cwd = rootDir) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      env: { ...sharedEnv, NODE_OPTIONS: sharedEnv.NODE_OPTIONS || '--max-old-space-size=1536' },
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} exited with code ${code}`));
    });
  });
}

async function probeOnce(url) {
  try {
    const r = await fetch(url);
    return r.status < 500;
  } catch {
    return false;
  }
}

async function waitBackendReady(checkUrl, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await probeOnce(checkUrl)) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

function forwardRequest(req, res, targetPort) {
  const proxyReq = http.request(
    {
      hostname: '127.0.0.1',
      port: targetPort,
      path: req.url || '/',
      method: req.method,
      headers: {
        ...req.headers,
        'x-forwarded-host': req.headers['x-forwarded-host'] || req.headers.host || '',
        'x-forwarded-proto':
          req.headers['x-forwarded-proto'] || (req.socket?.encrypted ? 'https' : 'http'),
      },
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res, { end: true });
    },
  );

  proxyReq.on('error', (err) => {
    if (!res.headersSent) {
      res.writeHead(503, { 'Content-Type': 'application/json', 'Retry-After': '3' });
      res.end(
        JSON.stringify({
          success: false,
          message: `Tisuka upstream starting (${bootingState})`,
          detail: err.message,
        }),
      );
    } else {
      res.end();
    }
  });

  req.pipe(proxyReq, { end: true });
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const isApi = urlPath.startsWith('/api/v1') || urlPath.startsWith('/api/docs');
  if (isApi) {
    if (!apiReady) {
      await waitBackendReady(`http://127.0.0.1:${apiPort}/api/v1/health`, 12000).then((ok) => {
        if (ok) apiReady = true;
      });
    }
    if (!apiReady) {
      res.writeHead(503, { 'Content-Type': 'application/json', 'Retry-After': '5' });
      return res.end(JSON.stringify({ success: false, message: `API initializing (${bootingState})` }));
    }
    return forwardRequest(req, res, apiPort);
  }
  if (!webReady) {
    await waitBackendReady(`http://127.0.0.1:${webPort}/`, 12000).then((ok) => {
      if (ok) webReady = true;
    });
  }
  if (!webReady) {
    res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '5' });
    return res.end(
      `<!doctype html><html><body style="font-family:sans-serif;padding:40px;text-align:center"><h2>Tisuka — Crafted For Modern Kitchen</h2><p>Storefront is starting up (${bootingState}). Please refresh in a few seconds...</p></body></html>`,
    );
  }
  return forwardRequest(req, res, webPort);
});

server.listen(publicPort, '0.0.0.0', () => {
  console.log(`[Tisuka Hostinger Runtime] Unified gateway listening on http://0.0.0.0:${publicPort}`);
});

async function bootstrapProcesses() {
  const hasPrisma = fs.existsSync(path.join(rootDir, 'node_modules/.prisma/client/index.js'));
  const hasShared = fs.existsSync(path.join(rootDir, 'packages/shared/dist/index.js'));
  const hasApi = fs.existsSync(path.join(rootDir, 'apps/api/dist/main.js'));
  const hasWeb = fs.existsSync(path.join(rootDir, 'apps/web/.next/BUILD_ID'));

  if (!hasPrisma || !hasShared || !hasApi || !hasWeb) {
    bootingState = 'BUILDING';
    console.log('[Tisuka Hostinger Runtime] Missing compiled artifacts — running npm run build...');
    const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    await runCommandAsync(npmBin, ['run', 'build'], rootDir);
  }

  bootingState = 'LAUNCHING_SERVICES';
  console.log(`[Tisuka Hostinger Runtime] Booting API on :${apiPort} and Web on :${webPort}`);

  apiProc = spawn('node', ['apps/api/dist/main.js'], {
    cwd: rootDir,
    env: sharedEnv,
    stdio: 'inherit',
  });

  const nextBin = path.join(rootDir, 'node_modules/next/dist/bin/next');
  webProc = spawn(
    'node',
    [nextBin, 'start', '-p', String(webPort), '-H', '127.0.0.1'],
    {
      cwd: path.join(rootDir, 'apps/web'),
      env: sharedEnv,
      stdio: 'inherit',
    },
  );

  apiProc.on('exit', (code) => {
    console.error(`[Tisuka Hostinger Runtime] API exited (${code})`);
    if (code !== 0) process.exit(code || 1);
  });
  webProc.on('exit', (code) => {
    console.error(`[Tisuka Hostinger Runtime] Web exited (${code})`);
    if (code !== 0) process.exit(code || 1);
  });

  const [aOk, wOk] = await Promise.all([
    waitBackendReady(`http://127.0.0.1:${apiPort}/api/v1/health`, 45000),
    waitBackendReady(`http://127.0.0.1:${webPort}/`, 45000),
  ]);
  apiReady = aOk;
  webReady = wOk;
  bootingState = aOk && wOk ? 'READY' : 'PARTIAL';
  console.log(`[Tisuka Hostinger Runtime] Status: ${bootingState} (api=${aOk}, web=${wOk})`);
}

bootstrapProcesses().catch((err) => {
  console.error('[Tisuka Hostinger Runtime] Startup failed:', err);
  process.exit(1);
});

function shutdown(signal) {
  console.log(`[Tisuka Hostinger Runtime] Received ${signal}, shutting down cleanly...`);
  server.close();
  if (apiProc) apiProc.kill(signal);
  if (webProc) webProc.kill(signal);
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
