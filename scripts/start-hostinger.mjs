import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Duplex } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import dotenv from 'dotenv';
import { buildAll, hasCompiledArtifacts } from './build-all.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const require = createRequire(path.join(rootDir, 'package.json'));

const envPath = path.resolve(rootDir, '.env');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

const publicPort = Number(process.env.PORT || 3000);
const internalApiUrl = 'http://127.0.0.1:4000/api/v1';
process.env.INTERNAL_API_URL = internalApiUrl;

let nestApp = null;
let apiHandler = null;
let nextApp = null;
let webHandler = null;
let bootingState = 'STARTING';
let bootingError = '';
let readyResolve = null;
const readyPromise = new Promise((resolve) => {
  readyResolve = resolve;
});

function runNodeBinary(scriptRelPath, args = [], cwd = rootDir) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(rootDir, scriptRelPath), ...args], {
      cwd,
      env: process.env,
      stdio: 'inherit',
    });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${scriptRelPath} ${args.join(' ')} exited with code ${code}`));
    });
  });
}

function dispatchInMemory(handler, reqPath, init = {}) {
  return new Promise((resolve, reject) => {
    const fakeSocket = new Duplex({
      read() {},
      write(_chunk, _enc, cb) {
        cb();
      },
    });
    fakeSocket.remoteAddress = '127.0.0.1';
    fakeSocket.encrypted = false;

    const req = new http.IncomingMessage(fakeSocket);
    req.method = (init.method || 'GET').toUpperCase();
    req.url = reqPath;

    const headers = {};
    if (init.headers) {
      const h = new Headers(init.headers);
      h.forEach((v, k) => {
        headers[k.toLowerCase()] = v;
      });
    }
    if (!headers.host) headers.host = '127.0.0.1:4000';
    req.headers = headers;

    let rawBody = null;
    if (init.body !== undefined && init.body !== null) {
      rawBody = Buffer.isBuffer(init.body)
        ? init.body
        : Buffer.from(typeof init.body === 'string' ? init.body : String(init.body));
      if (!headers['content-length']) headers['content-length'] = String(rawBody.length);
    }

    const res = new http.ServerResponse(req);
    const chunks = [];
    const origWriteHead = res.writeHead.bind(res);
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.writeHead = (statusCode, statusMessage, hdrs) => {
      if (typeof statusMessage === 'object' && statusMessage !== null) {
        hdrs = statusMessage;
        statusMessage = undefined;
      }
      res.statusCode = statusCode;
      if (hdrs) {
        for (const [k, v] of Object.entries(hdrs)) {
          if (v !== undefined) res.setHeader(k, v);
        }
      }
      return res;
    };

    res.write = (chunk, encoding, cb) => {
      if (typeof encoding === 'function') {
        cb = encoding;
        encoding = undefined;
      }
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
      }
      if (typeof cb === 'function') cb();
      return true;
    };

    res.end = (chunk, encoding, cb) => {
      if (typeof chunk === 'function') {
        cb = chunk;
        chunk = undefined;
      } else if (typeof encoding === 'function') {
        cb = encoding;
        encoding = undefined;
      }
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding || 'utf8'));
      }
      const resHeaders = new Headers();
      for (const [k, v] of Object.entries(res.getHeaders())) {
        if (v === undefined) continue;
        if (Array.isArray(v)) {
          for (const item of v) resHeaders.append(k, String(item));
        } else {
          resHeaders.set(k, String(v));
        }
      }
      const bodyBuf = Buffer.concat(chunks);
      if (typeof cb === 'function') cb();
      res.emit('finish');
      resolve(new Response(bodyBuf, { status: res.statusCode || 200, headers: resHeaders }));
      return res;
    };

    // Suppress unused variable warnings while keeping defaults clean
    void origWriteHead;
    void origWrite;
    void origEnd;

    if (rawBody) req.push(rawBody);
    req.push(null);

    try {
      handler(req, res);
    } catch (err) {
      reject(err);
    }
  });
}

const originalFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = function tisukaInProcessFetch(input, init) {
  const rawUrl =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : input?.url || '';
  if (
    apiHandler &&
    (rawUrl.startsWith(internalApiUrl) ||
      rawUrl.startsWith('http://127.0.0.1:4000/api/v1') ||
      rawUrl.startsWith('http://127.0.0.1:4001/api/v1'))
  ) {
    const parsed = new URL(rawUrl);
    return dispatchInMemory(apiHandler, `${parsed.pathname}${parsed.search}`, init);
  }
  return originalFetch(input, init);
};

const server = http.createServer(async (req, res) => {
  if (!req.headers['x-forwarded-host'] && req.headers.host) {
    req.headers['x-forwarded-host'] = req.headers.host;
  }
  if (!req.headers['x-forwarded-proto']) {
    req.headers['x-forwarded-proto'] = req.socket?.encrypted ? 'https' : 'http';
  }

  if (
    bootingState !== 'READY' &&
    bootingState !== 'MISSING_DATABASE_URL' &&
    bootingState !== 'ERROR'
  ) {
    await Promise.race([
      readyPromise,
      new Promise((r) => setTimeout(r, 15000)),
    ]);
  }

  const urlPath = (req.url || '/').split('?')[0];
  const isSeoEndpoint =
    urlPath === '/robots.txt' ||
    urlPath === '/sitemap.xml' ||
    /^\/sitemap-[a-z0-9-]+\.xml$/i.test(urlPath);
  const isApi = urlPath.startsWith('/api/v1') || urlPath.startsWith('/api/docs') || isSeoEndpoint;

  if (isApi) {
    if (!apiHandler || bootingState !== 'READY') {
      res.writeHead(503, { 'Content-Type': 'application/json', 'Retry-After': '5' });
      return res.end(
        JSON.stringify({
          success: false,
          message: `API initializing (${bootingState})`,
          ...(bootingError ? { detail: bootingError } : {}),
        }),
      );
    }
    if (isSeoEndpoint) {
      const qs = (req.url || '').includes('?') ? (req.url || '').slice((req.url || '').indexOf('?')) : '';
      req.url = `/api/v1/seo${urlPath}${qs}`;
    }
    return apiHandler(req, res);
  }

  if (!webHandler || bootingState !== 'READY') {
    res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '5' });
    return res.end(
      `<!doctype html><html><body style="font-family:sans-serif;padding:40px;text-align:center"><h2>Tisuka — Crafted For Modern Kitchen</h2><p>Application status: <strong>${bootingState}</strong>${bootingError ? ` — ${bootingError}` : ''}</p></body></html>`,
    );
  }

  // Normalize trailing slash (e.g. Hostinger DirectorySlash /admin -> /admin/)
  // so Next.js renders directly without bouncing 308 <-> 301.
  if (urlPath.length > 1 && urlPath.endsWith('/')) {
    const qs = (req.url || '').includes('?') ? (req.url || '').slice((req.url || '').indexOf('?')) : '';
    req.url = `${urlPath.slice(0, -1)}${qs}`;
  }

  return webHandler(req, res);
});

server.listen(publicPort, '0.0.0.0', () => {
  console.log(`[Tisuka Hostinger Runtime] Unified gateway listening on http://0.0.0.0:${publicPort}`);
});

async function ensureRemoteDatabaseInitialized() {
  const dbUrl = (process.env.DATABASE_URL || '').trim();
  if (!dbUrl) {
    bootingState = 'MISSING_DATABASE_URL';
    bootingError =
      'Connect Supabase PostgreSQL (or set DATABASE_URL in Hostinger Environment Variables) and redeploy.';
    console.warn(`[Tisuka Hostinger Runtime] ${bootingError}`);
    return false;
  }

  if (dbUrl.includes('127.0.0.1:54329')) {
    return true;
  }

  const { PrismaClient } = require(path.join(rootDir, 'node_modules/@prisma/client'));
  async function checkSchemaState() {
    const prisma = new PrismaClient();
    let needsBootstrap = false;
    let needsSchemaSync = false;
    try {
      const roleCount = await prisma.role.count();
      if (roleCount === 0) needsBootstrap = true;
      const cols = await prisma.$queryRawUnsafe(
        "SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'media_assets' AND column_name = 'data_bytes' LIMIT 1",
      );
      const reviewMediaTbl = await prisma.$queryRawUnsafe(
        "SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'product_review_media' LIMIT 1",
      );
      const shiprocketCol = await prisma.$queryRawUnsafe(
        "SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'shipments' AND column_name = 'external_shipment_id' LIMIT 1",
      );
      if (
        !Array.isArray(cols) ||
        cols.length === 0 ||
        !Array.isArray(reviewMediaTbl) ||
        reviewMediaTbl.length === 0 ||
        !Array.isArray(shiprocketCol) ||
        shiprocketCol.length === 0
      ) {
        needsSchemaSync = true;
      }
    } catch {
      needsBootstrap = true;
    } finally {
      await prisma.$disconnect().catch(() => undefined);
    }
    return { needsBootstrap, needsSchemaSync };
  }

  let { needsBootstrap, needsSchemaSync } = await checkSchemaState();

  if (needsBootstrap || needsSchemaSync) {
    bootingState = 'INITIALIZING_POSTGRES_SCHEMA';
    for (let attempt = 1; attempt <= 3; attempt++) {
      // Stagger simultaneous Hostinger workers so one worker completes DDL first
      if (attempt === 1) {
        await new Promise((r) => setTimeout(r, Math.floor(Math.random() * 1200)));
        const recheck = await checkSchemaState();
        needsBootstrap = recheck.needsBootstrap;
        needsSchemaSync = recheck.needsSchemaSync;
        if (!needsBootstrap && !needsSchemaSync) {
          console.log('[Tisuka Hostinger Runtime] PostgreSQL schema already synced by peer worker.');
          break;
        }
      }

      console.log(
        needsBootstrap
          ? `[Tisuka Hostinger Runtime] Empty/uninitialized PostgreSQL detected — pushing schema & seeding (attempt ${attempt}/3)...`
          : `[Tisuka Hostinger Runtime] Updating PostgreSQL schema (attempt ${attempt}/3)...`,
      );
      try {
        await runNodeBinary('node_modules/prisma/build/index.js', [
          'db',
          'push',
          '--schema=packages/db/prisma/schema.prisma',
          '--skip-generate',
        ]);
        if (needsBootstrap) {
          await runNodeBinary('packages/db/scripts/apply-constraints.mjs', []);
          await runNodeBinary(
            'node_modules/tsx/dist/cli.mjs',
            ['prisma/seed.ts'],
            path.join(rootDir, 'packages/db'),
          );
          console.log('[Tisuka Hostinger Runtime] PostgreSQL schema, constraints, and initial data seeded.');
        } else {
          console.log('[Tisuka Hostinger Runtime] PostgreSQL schema synced.');
        }
        break;
      } catch (err) {
        await new Promise((r) => setTimeout(r, 2000));
        const afterErr = await checkSchemaState();
        if (!afterErr.needsBootstrap && !afterErr.needsSchemaSync) {
          console.log('[Tisuka Hostinger Runtime] PostgreSQL schema synced by concurrent worker.');
          break;
        }
        if (attempt === 3) throw err;
      }
    }
  }

  return true;
}

async function bootstrapInProcess() {
  if (!hasCompiledArtifacts()) {
    bootingState = 'BUILDING_ARTIFACTS';
    console.log('[Tisuka Hostinger Runtime] Missing compiled artifacts — building via node...');
    await buildAll();
  }

  const dbOk = await ensureRemoteDatabaseInitialized();
  if (!dbOk) {
    readyResolve?.();
    return;
  }

  // After any DDL bootstrap (which requires session mode), switch Supabase Supavisor
  // URLs to transaction pooling (:6543?pgbouncer=true) with bounded pool size so
  // multiple Hostinger workers never exhaust session pooler slots (EMAXCONNSESSION).
  try {
    const parsed = new URL((process.env.DATABASE_URL || '').trim());
    if (!parsed.hostname.includes('127.0.0.1') && parsed.hostname !== 'localhost') {
      if (parsed.hostname.endsWith('.pooler.supabase.com') && (parsed.port === '5432' || !parsed.port)) {
        parsed.port = '6543';
        parsed.searchParams.set('pgbouncer', 'true');
      }
      if (!parsed.searchParams.has('connection_limit')) {
        parsed.searchParams.set('connection_limit', '3');
      }
      process.env.DATABASE_URL = parsed.toString();
    }
  } catch {
    // keep original DATABASE_URL
  }

  bootingState = 'LAUNCHING_SERVICES';
  console.log('[Tisuka Hostinger Runtime] Initializing unified in-process NestJS API + Next.js Web...');

  const { createConfiguredNestApp } = require(path.join(rootDir, 'apps/api/dist/main.js'));
  nestApp = await createConfiguredNestApp();
  await nestApp.init();
  apiHandler = nestApp.getHttpAdapter().getInstance();

  const nextModule = require(path.join(rootDir, 'node_modules/next'));
  const createNext = typeof nextModule === 'function' ? nextModule : nextModule.default;
  nextApp = createNext({
    dev: false,
    dir: path.join(rootDir, 'apps/web'),
  });
  await nextApp.prepare();
  webHandler = nextApp.getRequestHandler();

  bootingState = 'READY';
  readyResolve?.();
  console.log('[Tisuka Hostinger Runtime] Status: READY (unified single-process API + Web active)');
}

bootstrapInProcess().catch((err) => {
  bootingState = 'ERROR';
  bootingError = err?.message || 'Startup error';
  readyResolve?.();
  console.error('[Tisuka Hostinger Runtime] Startup failed:', err);
  setTimeout(() => process.exit(1), 500);
});

async function shutdown(signal) {
  console.log(`[Tisuka Hostinger Runtime] Received ${signal}, shutting down cleanly...`);
  server.close();
  try {
    if (nestApp) await nestApp.close();
  } catch {
    // ignore
  }
  try {
    if (nextApp && typeof nextApp.close === 'function') await nextApp.close();
  } catch {
    // ignore
  }
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
