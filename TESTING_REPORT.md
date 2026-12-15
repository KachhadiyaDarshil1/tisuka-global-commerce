# Production-Readiness Audit & Testing Report

## 1. Executive Assessment
- **Core Platform Status**: All application-level architecture, database schema, single-seller prepaid-only enforcement, Super Admin RBAC, encrypted backup verification & configuration restoration, SSR SEO engine, and error monitoring persistence are implemented and verified end-to-end against PostgreSQL, NestJS API (`apps/api`), and Next.js (`apps/web`).
- **External Production Launch Readiness**: **Conditional — NOT yet ready for live external customer traffic** until deployment prerequisites listed in **Section 4 (Remaining Limitations & Prerequisites)** are provisioned (production cryptographic secrets, external managed PostgreSQL/Redis, verified live gateway/courier/SMTP/GSC credentials, and live external webhook callbacks).

---

## 2. Issues Identified & Fixed During Production-Readiness Audit

1. **Cart IDOR & Stock Over-Allocation (`apps/api/src/modules/cart-checkout/cart.service.ts`)**
   - *Finding*: `updateItemQty` modified or deleted `cart_items` by `itemId` without scoping to `cartId`, and lacked inventory cap checks when incrementing existing items.
   - *Fix*: Scoped `updateMany`/`deleteMany` strictly by `{ id: params.itemId, cartId: summary.id }` and enforced `availableStock >= targetQty` in both `addItem` and `updateItemQty`. Verified in E2E tests.

2. **Unhandled Exception Persistence (`apps/api/src/common/http-exception.filter.ts`, `main.ts`, `EnterpriseSystemModules.tsx`)**
   - *Finding*: `StructuredExceptionFilter` formatted error JSON responses without persisting HTTP 500+ failures to `system_logs`, and the System Health UI did not display `errorLogs` or uptime.
   - *Fix*: Injected `PrismaService` into `StructuredExceptionFilter` so 500+ exceptions log to stderr and write structured records (`level: 'ERROR'`, `module: 'HTTP_API'`) to `system_logs`; rendered `errorLogs` and `uptimeSeconds` in the System Health module.

3. **Encrypted Backup Decryption Verification & Restoration (`system-admin.service.ts`, `system-admin.controller.ts`, `EnterpriseSystemModules.tsx`)**
   - *Finding*: `verifyBackup` only compared file SHA-256 hashes without verifying AES-256-GCM decryption or JSON integrity, and no restore endpoint or UI action existed.
   - *Fix*: Anchored backup paths cleanly to repository root `data/backups`, upgraded `verifyBackup` to validate SHA-256 + AES-256-GCM decryption + JSON entity counts, and added `POST /api/v1/admin/backups/:id/restore` (`DRY_RUN` and atomic `RESTORE_CONFIG` with audit logging and prepaid-rule protection). Verified in E2E tests.

4. **Pre-Dispatch Order Cancellation Stock Consistency (`apps/api/src/modules/orders/orders.service.ts`)**
   - *Finding*: `cancelCustomerOrder` marked pre-dispatch orders `CANCELLED` without restocking allocated `inventory_items.on_hand` or recording `stock_movements`.
   - *Fix*: Added atomic inventory restock and `StockMovement` (`ORDER_CANCELLATION`) inside `cancelCustomerOrder`. Verified in E2E tests.

5. **Shipping Label Manifest, Invoice Endpoint & Webhook Secret Hashing (`orders.controller.ts`, `orders.service.ts`, `system-admin.service.ts`)**
   - *Finding*: `Shipment.labelUrl` referenced `/api/v1/orders/:orderNumber/label/:trackingNumber` with no route handler, invoices lacked a backend API payload endpoint, and `createWebhook` stored `secretHash` unhashed.
   - *Fix*: Added `GET /api/v1/orders/:orderNumber/label/:trackingNumber`, `GET /api/v1/me/orders/:orderNumber/invoice` (wired into customer Order Details), and SHA-256 hashing in `createWebhookEndpoint`.

6. **Super Admin Responsive Layout & RBAC Menu Filtering (`apps/web/src/components/admin/AdminShell.tsx`)**
   - *Finding*: Fixed `w-72` admin sidebar lacked a mobile drawer toggle below `lg` breakpoints and displayed all 37 nav items regardless of staff permissions.
   - *Fix*: Added a collapsible mobile drawer with toggle/close controls and filtered sidebar items against each staff user's effective `permissions` (preserving full access for `SUPER_ADMIN`).

---

## 3. Verification Results (Run After Final Edits)

### A. Build & Typecheck Verification
- `npm.cmd run build --workspace=packages/shared` / `apps/api`: `nest build` exited `0` (0 errors).
- `npm.cmd run typecheck --workspace=apps/web`: `tsc --noEmit` exited `0` (0 errors).
- `npm.cmd run build --workspace=apps/web`: Next.js 15.5.29 exited `0` (51 routes built + `34.7 kB` SEO redirect middleware).

### B. Automated Security & E2E Test Suite (`node scripts/run-tests.mjs`)
- **Result**: **2 test files passed, 16/16 tests passed (0 failed, 0 skipped)**
  - `apps/api/test/security-and-prepaid.spec.ts` (**7/7 passed**): prepaid-only allow/deny matrix (`COD`, `PAY_LATER`, etc. rejected), Argon2id password hashing, AES-256-GCM encryption/decryption, HMAC-SHA256 verification/tamper rejection, CMS Zod schema safety, RBAC permission constants.
  - `apps/api/test/e2e-platform.spec.ts` (**9/9 passed**):
    1. Health endpoint (`prepaidOnly: true`, `singleSeller: true`).
    2. PostgreSQL `CHECK` constraints blocking `COD` / `PAY_LATER` / `UNPAID` / `over-capture` inserts directly at the DB layer.
    3. Catalog search & country/currency-scoped prepaid payment methods (`codEnabled: false`).
    4. Customer registration, OTP verification, and login session issuance.
    5. Payment integrity: `COD` rejected (`400`), zero HMAC secret leakage to browser, forged `/payments/verify` rejected (`403`), spoofed webhook rejected (`403`), `payment.pending` & `payment.failed` confirm zero orders and release reservations, expiry releases stock, retry creates a fresh attempt, duplicate capture webhook is idempotent (`1` order, atomic stock decrement).
    6. Customer privilege escalation rejected (`401`), Super Admin over-refund rejected (`400`), valid partial refund processed, COD admin overrides rejected (`400`), live theme persistence.
    7. SEO APIs (`robots.txt`, `sitemap.xml`, `sitemap-brands.xml`, Super Admin metadata sync to `/seo/public` and `/products/:slug`, 301 redirect resolution, GSC `PENDING_CREDENTIALS` without fabricated metrics).
    8. Cart IDOR cross-user mutation prevention, stock over-allocation rejection (`400`), AWB shipping label manifest (`200`), customer invoice endpoint (`200`), pre-dispatch cancellation inventory restock verified in DB.
    9. Least-privilege custom RBAC staff role (`orders.view` granted, unauthorized `/admin/backups` and `/admin/staff` rejected `403`), AES-256-GCM backup verification + `DRY_RUN` + `RESTORE_CONFIG`, CSV report export, and System Health (`HEALTHY`).

### C. Live Full-Stack & SSR HTML Probes (`node scripts/verify-live.mjs`)
- Started local PostgreSQL (`127.0.0.1:54329`), compiled NestJS API (`127.0.0.1:4000`), and Next.js production server (`127.0.0.1:3000`).
- **All 15 HTTP endpoint probes returned `200`**: `/api/v1/health`, `/api/v1/products`, `/api/v1/payments/methods?country=IN&currency=INR`, `/api/docs`, `/`, `/products`, `/categories`, `/brands`, `/cart`, `/checkout`, `/track-order`, `/admin/login`, `/robots.txt`, `/sitemap.xml`, `/sitemap-brands.xml`.
- **Live SSR HTML & Middleware checks passed**: homepage canonical, meta description, `Organization` & `WebSite` JSON-LD; `/cart` `noindex`; product `Product` & `BreadcrumbList` JSON-LD; immediate SSR HTML propagation of Super Admin product SEO edit; `301` middleware redirect resolution.

---

## 4. Remaining Limitations & Production Prerequisites
Before opening to live internet customer traffic, an operator must complete these environment & infrastructure prerequisites:
1. **Replace Development Fallback Secrets**: Set unique strong production values in `.env` / secrets manager for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ADMIN_JWT_SECRET`, `ENCRYPTION_KEY`, `CSRF_SECRET`, gateway `*_WEBHOOK_SECRET`, and set `NODE_ENV="production"` & `ALLOW_SAMPLE_SEED="false"`. Note: `dispatchSandboxGatewayCallback` automatically disables itself (`403 Forbidden`) when `NODE_ENV="production"`.
2. **Managed Database, Redis & Search**: Point `DATABASE_URL` to a hardened external PostgreSQL instance (local `@electric-sql/pglite` is intended for local dev/verification with `connection_limit=1`). Configure `REDIS_URL` so distributed caching and rate-limiting use Redis instead of per-process in-memory fallback (`RedisService.mode === 'memory'`), and provision OpenSearch/Meilisearch if scaling catalog search beyond PostgreSQL queries.
3. **Live Gateway, Courier, Messaging & Google Credentials**: Configure and verify live API credentials in Admin **Integration Centre** (`/admin/integrations`) for Razorpay/Cashfree/Stripe/PayPal, Shiprocket/DHL/FedEx, SMTP/SMS/WhatsApp, Cloud Object Storage + CDN, and Google Search Console / GA4 (currently remaining `PENDING_CREDENTIALS` without fabricated activity).
4. **Full Database Disaster Recovery**: Admin backup restore executes AES-256-GCM decryption verification (`DRY_RUN`) and transactional restoration of `WebsiteSetting` records (`RESTORE_CONFIG`); full disaster recovery including customer/order/catalog tables requires native `pg_dump` / `pg_restore` snapshots configured at the PostgreSQL host layer.
5. **Prepaid Cancellation Auto-Refund**: Pre-dispatch customer cancellation automatically restocks inventory and marks the order `CANCELLED`; refund settlement to the customer's payment source is currently processed/reconciled through Admin Refund Management rather than automatically calling an external gateway refund API during the cancel request.
