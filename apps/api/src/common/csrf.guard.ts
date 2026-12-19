import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { CryptoService } from './crypto.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function parseRawCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function resolveAllowedOrigins(req: Request): Set<string> {
  const allowed = new Set<string>();
  const rawList = [
    process.env.CORS_ORIGINS || 'http://127.0.0.1:3000,http://localhost:3000',
    process.env.APP_URL || '',
    process.env.NEXT_PUBLIC_SITE_URL || '',
  ]
    .join(',')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const candidate of rawList) {
    try {
      allowed.add(new URL(candidate).origin.toLowerCase());
    } catch {
      // ignore malformed env origin
    }
  }

  if (process.env.NODE_ENV !== 'production') {
    const host = req.headers?.host;
    if (host) {
      const proto =
        (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() ||
        req.protocol ||
        'http';
      allowed.add(`${proto}://${host}`.toLowerCase());
    }
  }
  return allowed;
}

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly crypto: CryptoService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const method = (req.method || 'GET').toUpperCase();

    if (SAFE_METHODS.has(method)) {
      return true;
    }

    const reqPath = (req.path || req.originalUrl || '').split('?')[0];

    // Payment and courier webhooks authenticate via independent HMAC-SHA256 signatures or carrier API keys
    if (
      /^\/api\/v1\/(payments|shipping)\/webhook\/[a-z0-9_-]+$/i.test(reqPath) ||
      reqPath === '/api/v1/courier-events/track'
    ) {
      return true;
    }

    // Additional defense-in-depth: verify Origin or Referer on browser-originated mutations
    const allowedOrigins = resolveAllowedOrigins(req);
    const originHeader = req.headers?.origin as string | undefined;
    const refererHeader = req.headers?.referer as string | undefined;

    if (originHeader) {
      let originNorm = '';
      try {
        originNorm = new URL(originHeader).origin.toLowerCase();
      } catch {
        throw new ForbiddenException('Invalid Origin header on state-changing request');
      }
      if (!allowedOrigins.has(originNorm)) {
        throw new ForbiddenException('Cross-origin mutation request rejected');
      }
    } else if (refererHeader) {
      let refererOrigin = '';
      try {
        refererOrigin = new URL(refererHeader).origin.toLowerCase();
      } catch {
        throw new ForbiddenException('Invalid Referer header on state-changing request');
      }
      if (!allowedOrigins.has(refererOrigin)) {
        throw new ForbiddenException('Cross-origin Referer mutation request rejected');
      }
    }

    // Enforce double-submit CSRF header when request carries customer or admin auth cookies
    const cookies =
      req.cookies && Object.keys(req.cookies).length > 0
        ? (req.cookies as Record<string, string>)
        : parseRawCookies(req.headers?.cookie);

    const hasCookieSession = Boolean(
      cookies['gcp_customer_token'] || cookies['gcp_admin_token'],
    );
    if (!hasCookieSession) {
      return true;
    }

    const csrfCookie = cookies['gcp_csrf'] || '';
    const headerRaw = req.headers['x-csrf-token'];
    const csrfHeader = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw || '';

    if (!this.crypto.verifyCsrfPair(csrfCookie, csrfHeader.trim())) {
      throw new ForbiddenException('Invalid or missing CSRF token');
    }

    return true;
  }
}
