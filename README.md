# Aurelia Global — Enterprise Single-Seller E-Commerce Platform & A–Z Super Admin Panel

A production-ready, full-stack international single-seller e-commerce platform built with **Next.js 15 (App Router + TypeScript + Tailwind CSS v4)**, **NestJS + OpenAPI**, **PostgreSQL + Prisma ORM**, and **Redis/BullMQ-ready caching & job queues**.

## Core Business & Security Guarantees

- **Single-Seller Only**: Zero vendor onboarding, zero third-party marketplaces, zero seller commissions.
- **100% Prepaid Only**: Strictly enforces prepaid online payment methods (`UPI`, `CARD`, `NET_BANKING`, `WALLET`, `PAYPAL`, `APPLE_PAY`, `GOOGLE_PAY`) gated by customer country & currency. Cash on Delivery (`COD`), Pay Later, and unpaid order confirmations are blocked at UI, validation, and backend service layers.
- **Verified Order Lifecycle**: Inventory is reserved temporarily during checkout, `PaymentAttempt` uses idempotency keys to prevent duplicate orders, and confirmed `Order` records are created exclusively after HMAC-SHA256 gateway signature verification.
- **Enterprise Security**: Argon2id password hashing, AES-256-GCM encrypted integration credentials & backups, HTTP-only session cookies, Super Admin TOTP MFA, brute-force rate limiting, 11 RBAC enterprise roles, and immutable audit logs.

## Architecture

- `apps/api` — NestJS REST API (`/api/v1/*`) + OpenAPI Swagger Docs (`/api/docs`)
- `apps/web` — Next.js 15 Customer Storefront (48 pages) & Protected Super Admin Panel (`/admin/*`, 37 modules)
- `packages/db` — Normalized PostgreSQL Prisma schema (~95 models), seed script, and zero-Docker local PostgreSQL (`PGlite`) runner
- `packages/shared` — Shared RBAC permissions, prepaid-only validators, safe schema-driven CMS block contracts, and currency formatters

## Quick Start (Local Development)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Bootstrap local PostgreSQL, push schema, and seed dev/staging catalog:
   ```bash
   node packages/db/scripts/bootstrap-db.mjs
   ```
3. Start local PostgreSQL (`127.0.0.1:54329`), NestJS API (`4000`), and Next.js Web (`3000`):
   - Terminal 1: `npm run db:local`
   - Terminal 2: `npm run dev:api`
   - Terminal 3: `npm run dev:web`
4. Run full API & Security test suite:
   ```bash
   node scripts/run-tests.mjs
   ```

## Default Dev/Staging Credentials (`ALLOW_SAMPLE_SEED=true`)

- **Super Admin Portal** (`/admin/login`): `owner@aureliaglobal.com` / `SuperAdmin@2026!`
- **Customer Account** (`/login`): `customer@example.com` / `Customer@2026!`
- **OpenAPI Swagger Docs**: `http://127.0.0.1:4000/api/docs`

> **Production Note**: Set `NODE_ENV=production`, `ALLOW_SAMPLE_SEED=false`, strong random secrets in `.env`, and deploy via `docker-compose.yml` with managed PostgreSQL 16 and Redis 7.
