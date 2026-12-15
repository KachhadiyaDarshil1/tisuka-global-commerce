import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
dotenv.config({ path: path.resolve(rootDir, '.env') });

const publicPort = Number(process.env.PORT || 3000);
const apiPort = publicPort === 4000 ? 4001 : Number(process.env.API_PORT || 4000);
const webPort = publicPort === 3001 ? 3002 : 3001;
const internalApiUrl = `http://127.0.0.1:${apiPort}/api/v1`;

const sharedEnv = {
  ...process.env,
  API_PORT: String(apiPort),
  INTERNAL_API_URL: internalApiUrl,
};

console.log(`[Tisuka Hostinger Runtime] Booting API on :${apiPort}, Web on :${webPort}, Gateway on :${publicPort}`);

const apiProc = spawn('node', ['apps/api/dist/main.js'], {
  cwd: rootDir,
  env: sharedEnv,
  stdio: 'inherit',
});

const nextBin = path.join(rootDir, 'node_modules/next/dist/bin/next');
const webProc = spawn(
  'node',
  [nextBin, 'start', '-p', String(webPort), '-H', '127.0.0.1'],
  {
    cwd: path.join(rootDir, 'apps/web'),
    env: sharedEnv,
    stdio: 'inherit',
  },
);

let apiReady = false;
let webReady = false;

async function probeOnce(url) {
  try {
    const r = await fetch(url);
    return r.status < 500;
  } catch {
    return false;
  }
}

async function waitBackendReady(targetPort, checkUrl, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await probeOnce(checkUrl)) return true;
    await new Promise((r) => setTimeout(r, 250));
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
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, message: 'Upstream service starting', detail: err.message }));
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
      apiReady = await waitBackendReady(apiPort, `http://127.0.0.1:${apiPort}/api/v1/health`);
    }
    return forwardRequest(req, res, apiPort);
  }
  if (!webReady) {
    webReady = await waitBackendReady(webPort, `http://127.0.0.1:${webPort}/`);
  }
  return forwardRequest(req, res, webPort);
});

server.listen(publicPort, '0.0.0.0', () => {
  console.log(`[Tisuka Hostinger Runtime] Unified gateway listening on http://0.0.0.0:${publicPort}`);
});

// Background pre-warm status flags
waitBackendReady(apiPort, `http://127.0.0.1:${apiPort}/api/v1/health`, 30000).then((ok) => {
  apiReady = ok;
  if (ok) console.log('[Tisuka Hostinger Runtime] API ready');
});
waitBackendReady(webPort, `http://127.0.0.1:${webPort}/`, 30000).then((ok) => {
  webReady = ok;
  if (ok) console.log('[Tisuka Hostinger Runtime] Web ready');
});

function shutdown(signal) {
  console.log(`[Tisuka Hostinger Runtime] Received ${signal}, shutting down cleanly...`);
  server.close();
  apiProc.kill(signal);
  webProc.kill(signal);
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
apiProc.on('exit', (code) => {
  console.error(`[Tisuka Hostinger Runtime] API exited (${code})`);
  if (code !== 0) process.exit(code || 1);
});
webProc.on('exit', (code) => {
  console.error(`[Tisuka Hostinger Runtime] Web exited (${code})`);
  if (code !== 0) process.exit(code || 1);
});
