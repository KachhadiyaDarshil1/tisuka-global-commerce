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
const port = Number(process.env.LOCAL_PG_PORT || 54329);
const db = new PGlite(dataDir);
await db.waitReady;

const pgServer = new PGLiteSocketServer({
  db,
  host: '127.0.0.1',
  port,
  connectionQueueTimeout: 30000,
});
await pgServer.start();
console.log('1. PostgreSQL up on 54329');

const apiProc = spawn('node', ['apps/api/dist/main.js'], {
  cwd: rootDir,
  env: process.env,
  stdio: 'inherit',
});

const webProc = spawn('npx.cmd', ['next', 'start', '-p', '3000'], {
  cwd: path.join(rootDir, 'apps/web'),
  env: process.env,
  stdio: 'inherit',
  shell: true,
});

async function waitForUrl(url, maxWaitMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return r;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

let failed = false;
try {
  await waitForUrl('http://127.0.0.1:4000/api/v1/health');
  await waitForUrl('http://127.0.0.1:3000/');

  const checks = [
    'http://127.0.0.1:4000/api/v1/health',
    'http://127.0.0.1:4000/api/v1/products',
    'http://127.0.0.1:4000/api/v1/payments/methods?country=IN&currency=INR',
    'http://127.0.0.1:4000/api/docs',
    'http://127.0.0.1:3000/',
    'http://127.0.0.1:3000/products',
    'http://127.0.0.1:3000/categories',
    'http://127.0.0.1:3000/brands',
    'http://127.0.0.1:3000/cart',
    'http://127.0.0.1:3000/checkout',
    'http://127.0.0.1:3000/track-order',
    'http://127.0.0.1:3000/admin/login',
    'http://127.0.0.1:3000/robots.txt',
    'http://127.0.0.1:3000/sitemap.xml',
    'http://127.0.0.1:3000/sitemap-brands.xml',
  ];

  for (const url of checks) {
    const res = await fetch(url);
    console.log(`${res.status} ${url}`);
    if (!res.ok) {
      throw new Error(`Probe failed for ${url}: HTTP ${res.status}`);
    }
  }

  // Verify live SSR HTML metadata, JSON-LD, noindex, Super Admin edit propagation, and 301 redirect
  const homeHtml = await (await fetch('http://127.0.0.1:3000/')).text();
  if (
    !homeHtml.includes('rel="canonical"') ||
    !homeHtml.includes('name="description"') ||
    !homeHtml.includes('"@type":"Organization"') ||
    !homeHtml.includes('"@type":"WebSite"')
  ) {
    throw new Error('Home SSR HTML missing canonical, description, or Organization/WebSite JSON-LD');
  }

  const cartHtml = await (await fetch('http://127.0.0.1:3000/cart')).text();
  if (!cartHtml.includes('noindex')) {
    throw new Error('Private/transactional /cart page missing noindex robots meta tag');
  }

  const prodList = await (await fetch('http://127.0.0.1:4000/api/v1/products?limit=1')).json();
  const sampleSlug = prodList?.data?.items?.[0]?.slug || prodList?.items?.[0]?.slug;
  if (!sampleSlug) throw new Error('No seeded product slug returned for SEO HTML probe');

  const prodHtmlBefore = await (await fetch(`http://127.0.0.1:3000/products/${sampleSlug}`)).text();
  if (
    !prodHtmlBefore.includes('"@type":"Product"') ||
    !prodHtmlBefore.includes('"@type":"BreadcrumbList"') ||
    !prodHtmlBefore.includes('rel="canonical"')
  ) {
    throw new Error(`Product SSR HTML for ${sampleSlug} missing Product/BreadcrumbList JSON-LD or canonical`);
  }

  // Authenticate as Super Admin, update product SEO title, assert live rendered HTML updates immediately, then restore
  const loginRes = await fetch('http://127.0.0.1:4000/api/v1/admin/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: process.env.SEED_ADMIN_EMAIL || 'owner@aureliaglobal.com',
      password: process.env.SEED_ADMIN_PASSWORD || 'SuperAdmin@2026!',
    }),
  });
  const loginJson = await loginRes.json();
  const adminToken = loginJson?.data?.accessToken;
  if (!adminToken) throw new Error('Failed to authenticate Super Admin during live SEO probe');

  const markerTitle = `Live Verified SEO ${Date.now()}`;
  const prevSeo = await (
    await fetch(`http://127.0.0.1:4000/api/v1/seo/public?entityType=PRODUCT&slug=${sampleSlug}`)
  ).json();
  const oldMeta = prevSeo?.data?.entityMeta;

  await fetch('http://127.0.0.1:4000/api/v1/admin/seo/metadata', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      entityType: 'PRODUCT',
      entityId: sampleSlug,
      slug: sampleSlug,
      title: markerTitle,
      description: 'Live probe description verified from PostgreSQL.',
    }),
  });

  const prodHtmlAfter = await (await fetch(`http://127.0.0.1:3000/products/${sampleSlug}`)).text();
  if (!prodHtmlAfter.includes(markerTitle)) {
    throw new Error('Super Admin SEO update did not appear in rendered product SSR HTML');
  }

  await fetch('http://127.0.0.1:4000/api/v1/admin/seo/metadata', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      entityType: 'PRODUCT',
      entityId: sampleSlug,
      slug: sampleSlug,
      title: oldMeta?.title || prodList.data.items[0].name,
      description: oldMeta?.description || prodList.data.items[0].shortDescription || prodList.data.items[0].name,
    }),
  });

  // Verify 301 middleware redirect
  const redirRes = await fetch('http://127.0.0.1:4000/api/v1/admin/seo/redirects', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ fromPath: '/live-seo-redirect-test', toPath: '/products', statusCode: 301 }),
  });
  const redirId = (await redirRes.json())?.data?.id;
  const redirCheck = await fetch('http://127.0.0.1:3000/live-seo-redirect-test', { redirect: 'manual' });
  if (redirCheck.status !== 301 && redirCheck.status !== 308) {
    throw new Error(`Expected 301 redirect from middleware, got HTTP ${redirCheck.status}`);
  }
  if (redirId) {
    await fetch(`http://127.0.0.1:4000/api/v1/admin/seo/redirects/${redirId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
  }

  console.log('ALL LIVE FULL-STACK + SEO HTML PROBES PASSED');
} catch (err) {
  console.error(err);
  failed = true;
} finally {
  apiProc.kill();
  webProc.kill();
  await pgServer.stop();
  await db.close();
  process.exit(failed ? 1 : 0);
}
