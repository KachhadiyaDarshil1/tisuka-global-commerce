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
    <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 py-6 sm:py-10">
      <div className="grid lg:grid-cols-12 gap-6 sm:gap-8">
        <aside className="lg:col-span-3 min-w-0 space-y-2">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
            <p className="font-semibold text-slate-900">
              {customer.profile?.firstName} {customer.profile?.lastName}
            </p>
            <p className="text-xs text-slate-500 truncate">{customer.email}</p>
            {customer.loyaltyAccount && (
              <p className="mt-1.5 text-xs font-semibold text-[#9f2089]">
                {customer.loyaltyAccount.tier} Member • {customer.loyaltyAccount.pointsBalance} pts
              </p>
            )}
          </div>
          <nav className="rounded-xl border border-slate-200 bg-white p-2 flex lg:block overflow-x-auto no-scrollbar gap-1.5 lg:space-y-1">
            {ACCOUNT_LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`shrink-0 whitespace-nowrap block rounded-lg px-3 py-1.5 lg:py-2 text-xs sm:text-sm font-medium transition-colors ${
                  pathname === l.href
                    ? 'bg-[#9f2089] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {l.label}
              </Link>
            ))}
            <button
              type="button"
              onClick={logoutCustomer}
              className="shrink-0 whitespace-nowrap lg:w-full text-left rounded-lg px-3 py-1.5 lg:py-2 text-xs sm:text-sm font-medium text-rose-600 hover:bg-rose-50"
            >
              Sign Out
            </button>
          </nav>
        </aside>
        <div className="lg:col-span-9 min-w-0 space-y-5">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{title}</h1>
          {children}
        </div>
      </div>
    </div>
  );
}
