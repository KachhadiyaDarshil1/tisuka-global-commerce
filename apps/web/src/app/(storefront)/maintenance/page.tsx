import Link from 'next/link';

export default function MaintenancePage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center space-y-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
        Scheduled Upgrade
      </p>
      <h1 className="font-editorial text-4xl font-bold text-slate-900">
        Storefront Under Maintenance
      </h1>
      <p className="text-sm text-slate-600">
        We are performing scheduled infrastructure updates. Existing prepaid orders continue shipping without interruption.
      </p>
      <Link href="/admin" className="inline-block text-xs font-semibold text-slate-500 hover:underline pt-4">
        Owner Admin Portal →
      </Link>
    </div>
  );
}
