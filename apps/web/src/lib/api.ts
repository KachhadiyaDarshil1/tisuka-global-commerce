export const API_BASE =
  typeof window === 'undefined'
    ? process.env.INTERNAL_API_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      'http://127.0.0.1:4000/api/v1'
    : process.env.NEXT_PUBLIC_API_URL ||
      (!['127.0.0.1', 'localhost'].includes(window.location.hostname)
        ? `${window.location.origin}/api/v1`
        : 'http://127.0.0.1:4000/api/v1');

let cachedCsrfToken = '';

export function getGuestToken(): string {
  if (typeof window === 'undefined') return '';
  let token = localStorage.getItem('gcp_guest_token');
  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem('gcp_guest_token', token);
  }
  return token;
}

function readBrowserCookie(name: string): string {
  if (typeof document === 'undefined') return '';
  const pairs = document.cookie ? document.cookie.split(';') : [];
  for (const part of pairs) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    if (k === name) {
      const raw = part.slice(eq + 1).trim();
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return '';
}

async function ensureCsrfToken(): Promise<string> {
  const fromCookie = readBrowserCookie('gcp_csrf');
  if (fromCookie) {
    cachedCsrfToken = fromCookie;
    return fromCookie;
  }
  if (cachedCsrfToken) return cachedCsrfToken;
  try {
    const res = await fetch(`${API_BASE}/auth/csrf`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
    const json = await res.json().catch(() => null);
    const token = readBrowserCookie('gcp_csrf') || json?.data?.csrfToken || '';
    if (token) cachedCsrfToken = token;
    return token;
  } catch {
    return '';
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit & { token?: string; isAdmin?: boolean } = {},
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const method = (options.method || 'GET').toUpperCase();
  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(method);

  if (typeof window !== 'undefined') {
    const guest = getGuestToken();
    if (guest) headers.set('x-guest-token', guest);

    const tokenKey = options.isAdmin ? 'gcp_admin_jwt' : 'gcp_customer_jwt';
    const storedToken = options.token || localStorage.getItem(tokenKey);
    if (storedToken && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${storedToken}`);
    }

    if (isMutation && !headers.has('x-csrf-token')) {
      const csrf = await ensureCsrfToken();
      if (csrf) headers.set('x-csrf-token', csrf);
    }
  } else if (options.token) {
    headers.set('Authorization', `Bearer ${options.token}`);
  }

  const res = await fetch(`${API_BASE}${path.startsWith('/') ? path : `/${path}`}`, {
    ...options,
    headers,
    credentials: 'include',
    cache: 'no-store',
  });

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      (Array.isArray(json?.message) ? json.message.join(', ') : json?.message) ||
      `Request failed (${res.status})`;
    throw new Error(msg);
  }

  if (typeof window !== 'undefined') {
    if (json?.data?.csrfToken) {
      cachedCsrfToken = json.data.csrfToken;
    } else if (path === '/auth/logout' || path === '/admin/auth/logout') {
      cachedCsrfToken = '';
    }
  }

  return json?.data ?? json;
}
