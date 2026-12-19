'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, LayoutGrid, Package, ShoppingCart, User } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { StoreHeader } from '@/components/storefront/StoreHeader';
import { StoreFooter } from '@/components/storefront/StoreFooter';

export function StorefrontShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { bootstrap, cart, customer } = useStore();

  if (bootstrap?.maintenanceMode && pathname !== '/maintenance') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 text-center space-y-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#9f2089]">
          Scheduled Upgrade
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-slate-900">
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

  const mobileTabs = [
    { href: '/', label: 'Home', icon: Home },
    { href: '/categories', label: 'Categories', icon: LayoutGrid },
    { href: '/account/orders', label: 'Orders', icon: Package },
    { href: '/cart', label: 'Cart', icon: ShoppingCart, badge: cart?.itemCount || 0 },
    { href: customer ? '/account' : '/login', label: customer ? 'Account' : 'Sign In', icon: User },
  ];

  return (
    <div className="min-h-screen flex flex-col pb-16 md:pb-0">
      <StoreHeader />
      <main className="flex-1 min-w-0">{children}</main>
      <StoreFooter />

      {/* Mobile App-Like Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 grid grid-cols-5 h-16 px-1 shadow-[0_-2px_10px_rgba(0,0,0,0.04)]"
      >
        {mobileTabs.map((tab) => {
          const Icon = tab.icon;
          const active =
            tab.href === '/'
              ? pathname === '/'
              : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-[#9f2089] font-semibold' : 'text-slate-600'
              }`}
            >
              <div className="relative">
                <Icon className="h-5 w-5" />
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span
                    className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold text-white flex items-center justify-center tabular-nums"
                    style={{ backgroundColor: 'var(--brand-accent, #9f2089)' }}
                  >
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className="truncate max-w-full px-1">{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
