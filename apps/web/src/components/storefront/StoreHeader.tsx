'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  ShoppingBag,
  Heart,
  User,
  Globe,
  ShieldCheck,
  Menu,
  X,
  ArrowLeftRight,
  PackageSearch,
} from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { apiRequest } from '@/lib/api';
import { formatMoney } from '@gcp/shared';

export function StoreHeader() {
  const router = useRouter();
  const {
    country,
    currency,
    setLocale,
    bootstrap,
    commerceContext,
    cart,
    customer,
    compareIds,
  } = useStore();

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<any>(null);
  const [showSearchDrop, setShowSearchDrop] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: any[] = bootstrap?.menus?.HEADER || [
    { label: 'All Products', url: '/products' },
    { label: 'Audio', url: '/categories/audio-acoustics' },
    { label: 'Timepieces', url: '/categories/timepieces' },
    { label: 'Travel & Carry', url: '/categories/carry-travel' },
    { label: 'Desk & Studio', url: '/categories/desk-studio' },
    { label: 'Brands', url: '/brands' },
    { label: 'Journal', url: '/blog' },
  ];

  const brandName = bootstrap?.theme?.brandName || 'Tisuka';
  const logoUrl = bootstrap?.theme?.logoUrl || '/images/tisuka-logo.png';
  const countries: any[] = commerceContext?.countries || [
    { code: 'IN', name: 'India', defaultCurrency: 'INR' },
    { code: 'US', name: 'United States', defaultCurrency: 'USD' },
    { code: 'GB', name: 'United Kingdom', defaultCurrency: 'GBP' },
    { code: 'AE', name: 'UAE', defaultCurrency: 'AED' },
    { code: 'DE', name: 'Germany', defaultCurrency: 'EUR' },
    { code: 'SG', name: 'Singapore', defaultCurrency: 'SGD' },
  ];

  useEffect(() => {
    if (!query.trim()) {
      setSuggestions(null);
      return;
    }
    const timer = setTimeout(() => {
      apiRequest(`/search/suggestions?q=${encodeURIComponent(query.trim())}`)
        .then(setSuggestions)
        .catch(() => undefined);
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSearchDrop(false);
    router.push(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  const isSticky = bootstrap?.theme?.headerSticky !== false;

  return (
    <header className={`${isSticky ? 'sticky top-0 z-40' : 'relative z-40'} border-b border-stone-200 bg-white/95 backdrop-blur-md`}>
      {/* Top Trust & Global Bar */}
      <div className="bg-slate-950 text-stone-100 text-xs py-1.5 px-4">
        <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
            <span>
              100% Prepaid Insured Global Checkout • Direct Single-Seller Warranty
            </span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/track-order" className="hover:text-amber-300 flex items-center gap-1">
              <PackageSearch className="h-3.5 w-3.5" />
              <span>Track Order</span>
            </Link>
            <Link href="/contact" className="hover:text-amber-300 hidden sm:inline">
              Concierge Support
            </Link>
            <div className="flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5 text-amber-400" />
              <select
                aria-label="Select Country and Currency"
                value={`${country}:${currency}`}
                onChange={(e) => {
                  const [c, cur] = e.target.value.split(':');
                  setLocale(c, cur);
                }}
                className="bg-slate-900 text-stone-100 border border-slate-700 rounded px-1.5 py-0.5 text-xs focus:outline-none"
              >
                {countries.map((c) => (
                  <option key={c.code} value={`${c.code}:${c.defaultCurrency}`}>
                    {c.name} ({c.defaultCurrency})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Main Header Row */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 rounded-lg hover:bg-stone-100"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <img
              src={logoUrl}
              alt={`${brandName} — Crafted For Modern Kitchen`}
              className="h-9 sm:h-11 w-auto max-w-[180px] object-contain"
            />
            <span className="sr-only">{brandName}</span>
          </Link>
        </div>

        {/* Navigation Links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-700">
          {navItems.map((item) => (
            <Link
              key={item.url}
              href={item.url}
              className="hover:text-amber-700 transition-colors whitespace-nowrap"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Smart Search Bar */}
        <div className="relative flex-1 max-w-md hidden md:block">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={query}
              onFocus={() => setShowSearchDrop(true)}
              onBlur={() => setTimeout(() => setShowSearchDrop(false), 200)}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowSearchDrop(true);
              }}
              placeholder="Search headphones, watches, SKUs, brands..."
              className="w-full rounded-full border border-stone-300 bg-stone-50 pl-9 pr-4 py-1.5 text-sm focus:border-slate-900 focus:bg-white focus:outline-none"
            />
          </form>

          {showSearchDrop && suggestions && (
            <div className="absolute left-0 right-0 mt-2 rounded-xl border border-stone-200 bg-white p-3 shadow-2xl z-50">
              {suggestions.products?.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2">
                    Matching Products
                  </p>
                  {suggestions.products.map((p: any) => (
                    <Link
                      key={p.id}
                      href={`/products/${p.slug}`}
                      className="flex items-center gap-3 rounded-lg p-2 hover:bg-stone-50"
                    >
                      <img
                        src={p.imageUrl || '/images/products/placeholder.svg'}
                        alt={p.name}
                        className="h-9 w-9 rounded object-cover border border-stone-200"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900 truncate">{p.name}</p>
                        <p className="text-xs text-slate-500">SKU: {p.sku}</p>
                      </div>
                      <span className="text-xs font-semibold text-slate-900 tabular-nums">
                        {formatMoney(p.basePrice, 'INR')}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 px-2 py-1">No quick matches — press Enter for full search.</p>
              )}
            </div>
          )}
        </div>

        {/* Action Icons */}
        <div className="flex items-center gap-2 sm:gap-3">
          {compareIds.length > 0 && (
            <Link
              href="/compare"
              className="relative p-2 rounded-lg hover:bg-stone-100 text-slate-700"
              title="Compare Products"
            >
              <ArrowLeftRight className="h-5 w-5" />
              <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-amber-600 text-[10px] font-bold text-white flex items-center justify-center">
                {compareIds.length}
              </span>
            </Link>
          )}
          <Link
            href="/account/wishlist"
            className="p-2 rounded-lg hover:bg-stone-100 text-slate-700 hidden sm:inline-flex"
            title="Wishlist"
          >
            <Heart className="h-5 w-5" />
          </Link>
          <Link
            href={customer ? '/account' : '/login'}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 hover:bg-stone-100 text-sm font-medium text-slate-800"
          >
            <User className="h-5 w-5" />
            <span className="hidden xl:inline">
              {customer?.profile?.firstName || 'Account'}
            </span>
          </Link>
          <Link
            href="/cart"
            className="relative flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="tabular-nums">{cart?.itemCount || 0}</span>
          </Link>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-stone-200 bg-white px-4 py-4 space-y-3">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products..."
              className="w-full rounded-lg border border-stone-300 pl-9 pr-3 py-2 text-sm"
            />
          </form>
          <div className="grid grid-cols-2 gap-2">
            {navItems.map((item) => (
              <Link
                key={item.url}
                href={item.url}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-800 hover:bg-stone-100"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
