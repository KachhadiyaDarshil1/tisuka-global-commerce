import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  skipTrailingSlashRedirect: true,
  images: {
    unoptimized: true,
  },
  async rewrites() {
    const apiBase =
      process.env.INTERNAL_API_URL || 'http://127.0.0.1:4000/api/v1';
    return [
      {
        source: '/robots.txt',
        destination: `${apiBase}/seo/robots.txt`,
      },
      {
        source: '/sitemap.xml',
        destination: `${apiBase}/seo/sitemap.xml`,
      },
      {
        source: '/sitemap-:type.xml',
        destination: `${apiBase}/seo/sitemap-:type.xml`,
      },
    ];
  },
};

export default nextConfig;
