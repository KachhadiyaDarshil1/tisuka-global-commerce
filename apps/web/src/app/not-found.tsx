import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center space-y-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">404 Error</p>
      <h1 className="font-editorial text-5xl font-bold text-slate-900">Page Not Found</h1>
      <p className="text-sm text-slate-600 max-w-md">
        The page you requested may have moved or been redirected via our SEO Command Centre.
      </p>
      <div className="flex gap-3 pt-2">
        <Link href="/" className="rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white">
          Return Home
        </Link>
        <Link href="/products" className="rounded-xl border border-stone-300 px-6 py-3 text-sm font-semibold">
          Browse Products
        </Link>
      </div>
    </div>
  );
}
