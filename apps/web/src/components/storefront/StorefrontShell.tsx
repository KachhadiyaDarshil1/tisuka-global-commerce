'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useStore } from '@/context/StoreContext';
import { StoreHeader } from '@/components/storefront/StoreHeader';
import { StoreFooter } from '@/components/storefront/StoreFooter';

export function StorefrontShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { bootstrap } = useStore();

  if (bootstrap?.maintenanceMode && pathname !== '/maintenance') {
    return (
      <div className="min-h-screen bg-stone-50 flex flex-col items-center justify-center px-4 text-center space-y-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
          Scheduled Upgrade
        </p>
        <h1 className="font-editorial text-4xl font-bold text-slate-900">
          Storefront Under Maintenance
        </h1>
        <p className="text-sm text-slate-600 max-w-md">
          We are performing scheduled maintenance. Existing prepaid orders continue fulfilling normally.
        </p>
        <Link href="/admin" className="text-xs font-semibold text-slate-500 hover:underline pt-2">
          Owner Admin Portal →
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <StoreHeader />
      <main className="flex-1">{children}</main>
      <StoreFooter />
    </div>
  );
}
