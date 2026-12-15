'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useStore } from '@/context/StoreContext';

const ACCOUNT_LINKS = [
  { href: '/account', label: 'Dashboard' },
  { href: '/account/orders', label: 'My Orders' },
  { href: '/account/profile', label: 'My Profile & Privacy' },
  { href: '/account/addresses', label: 'Address Book' },
  { href: '/account/wishlist', label: 'Wishlist' },
  { href: '/account/returns', label: 'Return Requests' },
  { href: '/account/replacements', label: 'Replacements' },
  { href: '/account/refunds', label: 'Refund Tracking' },
  { href: '/account/reviews', label: 'My Reviews' },
  { href: '/account/questions', label: 'My Questions' },
  { href: '/account/notifications', label: 'Notification Centre' },
  { href: '/account/support', label: 'Customer Support' },
];

export function AccountShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { customer, logoutCustomer } = useStore();

  if (!customer) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
        <h1 className="font-editorial text-3xl font-bold">Customer Account</h1>
        <p className="text-sm text-slate-600">Sign in to access your dashboard, orders, and support tickets.</p>
        <Link href="/login" className="inline-block rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white">
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
      <div className="grid lg:grid-cols-12 gap-8">
        <aside className="lg:col-span-3 space-y-2">
          <div className="rounded-2xl border border-stone-200 bg-white p-4 mb-3">
            <p className="font-semibold text-slate-900">
              {customer.profile?.firstName} {customer.profile?.lastName}
            </p>
            <p className="text-xs text-slate-500 truncate">{customer.email}</p>
            {customer.loyaltyAccount && (
              <p className="mt-2 text-xs font-semibold text-amber-700">
                {customer.loyaltyAccount.tier} Member • {customer.loyaltyAccount.pointsBalance} pts
              </p>
            )}
          </div>
          <nav className="rounded-2xl border border-stone-200 bg-white p-2 space-y-1">
            {ACCOUNT_LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`block rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                  pathname === l.href
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-stone-100'
                }`}
              >
                {l.label}
              </Link>
            ))}
            <button
              type="button"
              onClick={logoutCustomer}
              className="w-full text-left rounded-xl px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
            >
              Sign Out
            </button>
          </nav>
        </aside>
        <div className="lg:col-span-9 space-y-6">
          <h1 className="font-editorial text-3xl font-bold text-slate-900">{title}</h1>
          {children}
        </div>
      </div>
    </div>
  );
}
