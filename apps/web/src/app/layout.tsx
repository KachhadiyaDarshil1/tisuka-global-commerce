import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import './globals.css';
import { StoreProvider } from '@/context/StoreContext';
import {
  buildOrganizationSchema,
  buildWebsiteSchema,
  fetchSeoPayload,
  resolveSiteOrigin,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0f172a',
};

export async function generateMetadata(): Promise<Metadata> {
  const seo = await fetchSeoPayload('PAGE', 'home');
  const globalSeo = seo?.global;
  const origin = resolveSiteOrigin(globalSeo);
  const siteName = globalSeo?.siteTitle?.split('—')[0]?.trim() || 'Tisuka';
  const defaultTitle =
    globalSeo?.siteTitle || 'Tisuka — Crafted For Modern Kitchen';
  const template = globalSeo?.titleTemplate || '%s | Tisuka';
  const description =
    globalSeo?.defaultDescription ||
    'Tisuka — Crafted For Modern Kitchen. Single-seller global storefront with 100% insured prepaid checkout and worldwide shipping.';

  const verification: Metadata['verification'] = {};
  if (globalSeo?.googleVerification) {
    verification.google = globalSeo.googleVerification;
  }
  if (globalSeo?.bingVerification) {
    verification.other = { 'msvalidate.01': globalSeo.bingVerification };
  }

  return {
    metadataBase: new URL(origin),
    title: {
      default: defaultTitle,
      template,
    },
    description,
    applicationName: siteName,
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: '32x32', type: 'image/x-icon' },
        { url: '/icon.svg', type: 'image/svg+xml' },
      ],
      shortcut: '/favicon.ico',
    },
    ...(Object.keys(verification).length > 0 ? { verification } : {}),
    openGraph: {
      siteName,
      type: 'website',
      title: defaultTitle,
      description,
      ...(globalSeo?.defaultOgImage ? { images: [{ url: globalSeo.defaultOgImage }] } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: defaultTitle,
      description,
      ...(globalSeo?.defaultOgImage ? { images: [globalSeo.defaultOgImage] } : {}),
    },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const seo = await fetchSeoPayload('PAGE', 'home');
  const origin = resolveSiteOrigin(seo?.global);
  const ga4Id = seo?.tracking?.ga4MeasurementId;
  const pixelId = seo?.tracking?.metaPixelId;
  const googleAdsId = seo?.tracking?.googleAdsId;

  const orgSchema = buildOrganizationSchema(origin, seo?.global);
  const websiteSchema = buildWebsiteSchema(origin, seo?.global);

  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
        />
      </head>
      <body className="min-h-screen antialiased">
        <StoreProvider>{children}</StoreProvider>
        {ga4Id && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4Id)}`}
              strategy="afterInteractive"
            />
            <Script id="ga4-init" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config',${JSON.stringify(ga4Id)});${
                googleAdsId ? `gtag('config',${JSON.stringify(googleAdsId)});` : ''
              }`}
            </Script>
          </>
        )}
        {pixelId && (
          <Script id="meta-pixel-init" strategy="afterInteractive">
            {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(pixelId)});fbq('track','PageView');`}
          </Script>
        )}
      </body>
    </html>
  );
}
