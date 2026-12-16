import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import dotenv from 'dotenv';
import { buildAll, hasCompiledArtifacts } from './build-all.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const require = createRequire(path.join(rootDir, 'package.json'));
const pidFilePath = path.join(os.tmpdir(), 'tisuka-hostinger-pids.json');
const watchdogPath = path.join(rootDir, 'scripts/child-watchdog.cjs');

const envPath = path.resolve(rootDir, '.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const publicPort = Number(process.env.PORT || 3000);
let apiPort = publicPort === 4000 ? 4001 : Number(process.env.API_PORT || 4000);
let webPort = publicPort === 3001 ? 3002 : 3001;
let internalApiUrl = `http://127.0.0.1:${apiPort}/api/v1`;

const sharedEnv = {
  ...process.env,
  API_PORT: String(apiPort),
  INTERNAL_API_URL: internalApiUrl,
};

function isProcessAlive(pid) {
  if (!pid || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

async function reapStaleOrphans() {
  try {
    if (!fs.existsSync(pidFilePath)) return;
    const raw = fs.readFileSync(pidFilePath, 'utf8');
    const prev = JSON.parse(raw);
    if (!prev || prev.parentPid === process.pid || isProcessAlive(prev.parentPid)) {
      return;
    }
    const stalePids = Array.isArray(prev.pids) ? prev.pids.filter((p) => Number.isInteger(p) && p > 0) : [];
    for (const pid of stalePids) {
      try {
        process.kill(pid, 'SIGTERM');
      } catch {
        // already dead
      }
    }
    if (stalePids.length > 0) {
      await new Promise((r) => setTimeout(r, 600));
      for (const pid of stalePids) {
        if (isProcessAlive(pid)) {
          try {
            process.kill(pid, 'SIGKILL');
          } catch {
            // ignore
          }
        }
      }
      console.log(`[Tisuka Hostinger Runtime] Reaped stale orphan child PIDs: ${stalePids.join(', ')}`);
    }
  } catch {
    // ignore corrupt/stale pid file
  }
}

function recordChildPids(pids) {
  try {
    fs.writeFileSync(
      pidFilePath,
      JSON.stringify({ parentPid: process.pid, pids: pids.filter(Boolean), ts: Date.now() }),
      'utf8',
    );
  } catch {
    // non-fatal
  }
}

function tryListenPort(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', () => resolve(null));
    srv.once('listening', () => {
      const addr = srv.address();
      const bound = typeof addr === 'object' && addr ? addr.port : port;
      srv.close(() => resolve(bound));
    });
    srv.listen(port, '127.0.0.1');
  });
}

async function findFreePort(preferredPort, excludePort = 0) {
  if (preferredPort > 0 && preferredPort !== excludePort && preferredPort !== publicPort) {
    const ok = await tryListenPort(preferredPort);
    if (ok) return ok;
  }
  const ephemeral = await tryListenPort(0);
  if (ephemeral && ephemeral !== excludePort && ephemeral !== publicPort) return ephemeral;
  return (await tryListenPort(0)) || preferredPort;
}

let apiProc = null;
let webProc = null;
let apiReady = false;
let webReady = false;
let bootingState = 'STARTING';
let bootingError = '';

function runNodeBinary(scriptRelPath, args = [], cwd = rootDir) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(rootDir, scriptRelPath), ...args], {
      cwd,
      env: sharedEnv,
      stdio: 'inherit',
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${scriptRelPath} ${args.join(' ')} exited with code ${code}`));
    });
  });
}

function probeOnce(targetPort, targetPath) {
  return new Promise((resolve) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: targetPort,
        path: targetPath,
        method: 'GET',
        agent: false,
        timeout: 2000,
      },
      (res) => {
        res.resume();
        const code = res.statusCode || 500;
        resolve({ ok: code < 500, reason: `HTTP ${code}` });
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error('timeout'));
    });
    req.on('error', (err) => {
      resolve({ ok: false, reason: err?.code || err?.message || 'connect error' });
    });
    req.end();
  });
}

async function waitBackendReady(targetPort, targetPath, timeoutMs = 20000) {
  const start = Date.now();
  let lastReason = 'no response';
  while (Date.now() - start < timeoutMs) {
    const res = await probeOnce(targetPort, targetPath);
    if (res.ok) return { ok: true, reason: res.reason };
    lastReason = res.reason;
    await new Promise((r) => setTimeout(r, 300));
  }
  console.warn(
    `[Tisuka Hostinger Runtime] Probe failed for http://127.0.0.1:${targetPort}${targetPath} (${lastReason})`,
  );
  return { ok: false, reason: lastReason };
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
  const isSeoEndpoint =
    urlPath === '/robots.txt' ||
    urlPath === '/sitemap.xml' ||
    /^\/sitemap-[a-z0-9-]+\.xml$/i.test(urlPath);
  const isApi = urlPath.startsWith('/api/v1') || urlPath.startsWith('/api/docs') || isSeoEndpoint;
  if (isApi) {
    if (isSeoEndpoint) {
      const qs = (req.url || '').includes('?') ? (req.url || '').slice((req.url || '').indexOf('?')) : '';
      req.url = `/api/v1/seo${urlPath}${qs}`;
    }
    const isInitializing =
      bootingState === 'STARTING' ||
      bootingState === 'BUILDING_ARTIFACTS' ||
      bootingState === 'INITIALIZING_POSTGRES_SCHEMA' ||
      bootingState === 'LAUNCHING_SERVICES';
    if (!apiReady && isInitializing) {
      await waitBackendReady(apiPort, '/api/v1/health', 12000).then((r) => {
        if (r.ok) apiReady = true;
      });
    }
    if (!apiReady) {
      res.writeHead(503, { 'Content-Type': 'application/json', 'Retry-After': '5' });
      return res.end(
        JSON.stringify({
          success: false,
          message: `API initializing (${bootingState})`,
          ...(bootingError ? { detail: bootingError } : {}),
        }),
      );
    }
    return forwardRequest(req, res, apiPort);
  }
  const isInitializingWeb =
    bootingState === 'STARTING' ||
    bootingState === 'BUILDING_ARTIFACTS' ||
    bootingState === 'INITIALIZING_POSTGRES_SCHEMA' ||
    bootingState === 'LAUNCHING_SERVICES';
  if (!webReady && isInitializingWeb) {
    await waitBackendReady(webPort, '/', 12000).then((r) => {
      if (r.ok) webReady = true;
    });
  }
  if (!webReady) {
    res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '5' });
    return res.end(
      `<!doctype html><html><body style="font-family:sans-serif;padding:40px;text-align:center"><h2>Tisuka — Crafted For Modern Kitchen</h2><p>Application status: <strong>${bootingState}</strong>${bootingError ? ` — ${bootingError}` : ''}</p></body></html>`,
    );
  }
  return forwardRequest(req, res, webPort);
});

server.listen(publicPort, '0.0.0.0', () => {
  console.log(`[Tisuka Hostinger Runtime] Unified gateway listening on http://0.0.0.0:${publicPort}`);
});

async function ensureRemoteDatabaseInitialized() {
  const dbUrl = (process.env.DATABASE_URL || '').trim();
  if (!dbUrl) {
    bootingState = 'MISSING_DATABASE_URL';
    bootingError = 'Connect Supabase PostgreSQL (or set DATABASE_URL in Hostinger Environment Variables) and redeploy.';
    console.warn(`[Tisuka Hostinger Runtime] ${bootingError}`);
    return false;
  }

  if (dbUrl.includes('127.0.0.1:54329')) {
    return true;
  }

  const { PrismaClient } = require(path.join(rootDir, 'node_modules/@prisma/client'));
  const prisma = new PrismaClient();
  let needsBootstrap = false;
  try {
    const roleCount = await prisma.role.count();
    if (roleCount === 0) needsBootstrap = true;
  } catch {
    needsBootstrap = true;
  } finally {
    await prisma.$disconnect().catch(() => undefined);
  }

  if (needsBootstrap) {
    bootingState = 'INITIALIZING_POSTGRES_SCHEMA';
    console.log('[Tisuka Hostinger Runtime] Empty/uninitialized PostgreSQL detected — pushing schema & seeding...');
    await runNodeBinary('node_modules/prisma/build/index.js', [
      'db',
      'push',
      '--schema=packages/db/prisma/schema.prisma',
      '--skip-generate',
    ]);
    await runNodeBinary('packages/db/scripts/apply-constraints.mjs', []);
    await runNodeBinary(
      'node_modules/tsx/dist/cli.mjs',
      ['prisma/seed.ts'],
      path.join(rootDir, 'packages/db'),
    );
    console.log('[Tisuka Hostinger Runtime] PostgreSQL schema, constraints, and initial data seeded.');
  }

  return true;
}

async function bootstrapProcesses() {
  if (!hasCompiledArtifacts()) {
    bootingState = 'BUILDING_ARTIFACTS';
    console.log('[Tisuka Hostinger Runtime] Missing compiled artifacts — building via node...');
    await buildAll();
  }

  const dbOk = await ensureRemoteDatabaseInitialized();
  if (!dbOk) {
    return;
  }

  await reapStaleOrphans();

  apiPort = await findFreePort(apiPort, publicPort);
  webPort = await findFreePort(webPort, apiPort);
  internalApiUrl = `http://127.0.0.1:${apiPort}/api/v1`;
  sharedEnv.API_PORT = String(apiPort);
  sharedEnv.INTERNAL_API_URL = internalApiUrl;
  sharedEnv.TISUKA_PARENT_PID = String(process.pid);

  bootingState = 'LAUNCHING_SERVICES';
  console.log(`[Tisuka Hostinger Runtime] Booting API on :${apiPort} and Web on :${webPort}`);

  apiProc = spawn(process.execPath, ['-r', watchdogPath, 'apps/api/dist/main.js'], {
    cwd: rootDir,
    env: sharedEnv,
    stdio: 'inherit',
  });

  const nextBin = path.join(rootDir, 'node_modules/next/dist/bin/next');
  webProc = spawn(
    process.execPath,
    ['-r', watchdogPath, nextBin, 'start', '-p', String(webPort), '-H', '127.0.0.1'],
    {
      cwd: path.join(rootDir, 'apps/web'),
      env: sharedEnv,
      stdio: 'inherit',
    },
  );
  recordChildPids([apiProc.pid, webProc.pid]);

  apiProc.on('exit', (code) => {
    console.error(`[Tisuka Hostinger Runtime] API exited (${code})`);
    if (code !== 0) {
      bootingState = 'ERROR';
      bootingError = `API process exited with code ${code}`;
    }
  });
  webProc.on('exit', (code) => {
    console.error(`[Tisuka Hostinger Runtime] Web exited (${code})`);
    if (code !== 0) {
      bootingState = 'ERROR';
      bootingError = `Web process exited with code ${code}`;
    }
  });

  const [aRes, wRes] = await Promise.all([
    waitBackendReady(apiPort, '/api/v1/health', 20000),
    waitBackendReady(webPort, '/', 20000),
  ]);
  apiReady = aRes.ok;
  webReady = wRes.ok;
  bootingState = apiReady && webReady ? 'READY' : 'PARTIAL';
  if (!apiReady || !webReady) {
    bootingError = `api=${aRes.ok ? 'ok' : aRes.reason}, web=${wRes.ok ? 'ok' : wRes.reason}`;
  }
  console.log(`[Tisuka Hostinger Runtime] Status: ${bootingState} (api=${apiReady}, web=${webReady})`);
}

bootstrapProcesses().catch((err) => {
  bootingState = 'ERROR';
  bootingError = err?.message || 'Startup error';
  console.error('[Tisuka Hostinger Runtime] Startup failed:', err);
});

function shutdown(signal) {
  console.log(`[Tisuka Hostinger Runtime] Received ${signal}, shutting down cleanly...`);
  server.close();
  if (apiProc) apiProc.kill(signal);
  if (webProc) webProc.kill(signal);
  try {
    if (fs.existsSync(pidFilePath)) {
      const raw = JSON.parse(fs.readFileSync(pidFilePath, 'utf8'));
      if (raw?.parentPid === process.pid) fs.unlinkSync(pidFilePath);
    }
  } catch {
    // ignore
  }
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
