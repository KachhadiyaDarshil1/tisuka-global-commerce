import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const SERVER_API_BASE =
  process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4000/api/v1';

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/images') ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    pathname.startsWith('/sitemap-') ||
    /\.[a-zA-Z0-9]{2,6}$/.test(pathname)
  ) {
    return NextResponse.next();
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 800);
    const res = await fetch(
      `${SERVER_API_BASE}/seo/redirects/resolve?path=${encodeURIComponent(pathname)}`,
      { cache: 'no-store', signal: controller.signal },
    );
    clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as {
        data?: { match?: boolean; toPath?: string; statusCode?: number };
        match?: boolean;
        toPath?: string;
        statusCode?: number;
      };
      const data = json?.data ?? json;
      if (data.match && data.toPath) {
        const destination = /^https?:\/\//i.test(data.toPath)
          ? data.toPath
          : new URL(data.toPath.startsWith('/') ? data.toPath : `/${data.toPath}`, request.url);
        const status = data.statusCode === 302 ? 302 : 301;
        return NextResponse.redirect(destination, status);
      }
    }
  } catch {
    // Allow request through if redirect service is unreachable
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
