'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  ShoppingCart,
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
    cartAnimPulse,
    customer,
    compareIds,
  } = useStore();

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<any>(null);
  const [showSearchDrop, setShowSearchDrop] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [categories, setCategories] = useState<any[]>([]);

  const menuItems: any[] = bootstrap?.menus?.HEADER || [];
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
    if (menuItems.length === 0) {
      apiRequest('/categories')
        .then((cats) => setCategories(Array.isArray(cats) ? cats.slice(0, 10) : []))
        .catch(() => undefined);
    }
  }, [menuItems.length]);

  const categoryStrip: { label: string; url: string }[] =
    menuItems.length > 0
      ? menuItems
      : [
          { label: 'All Products', url: '/products' },
          ...categories.map((c: any) => ({
            label: c.name,
            url: `/categories/${c.slug}`,
          })),
          { label: 'Categories', url: '/categories' },
          { label: 'Brands', url: '/brands' },
          { label: 'Track Order', url: '/track-order' },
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
    setMobileMenuOpen(false);
    router.push(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  const isSticky = bootstrap?.theme?.headerSticky !== false;

  const renderSuggestionsDropdown = () =>
    showSearchDrop &&
    suggestions && (
      <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl z-50">
        {suggestions.products?.length > 0 ? (
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 py-0.5">
              Products
            </p>
            {suggestions.products.map((p: any) => (
              <Link
                key={p.id}
                href={`/products/${p.slug}`}
                onClick={() => setShowSearchDrop(false)}
                className="flex items-center gap-3 rounded-lg p-2 hover:bg-slate-50"
              >
                <img
                  src={p.imageUrl || '/images/products/placeholder.svg'}
                  alt={p.name}
                  className="h-9 w-9 rounded-md object-cover border border-slate-200 bg-slate-50"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 truncate">{p.name}</p>
                  <p className="text-xs text-slate-500">SKU: {p.sku}</p>
                </div>
                <span className="text-xs font-bold text-slate-900 tabular-nums">
                  {formatMoney(p.basePrice, currency || 'INR')}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500 px-2 py-1.5">
            No quick matches — press Enter to search all products.
          </p>
        )}
      </div>
    );

  return (
    <header
      className={`${isSticky ? 'sticky top-0 z-40' : 'relative z-40'} border-b border-slate-200 bg-white`}
    >
      {/* Slim Trust & Locale Utility Row */}
      <div className="bg-slate-50 border-b border-slate-200/80 text-slate-600 text-[11px] sm:text-xs py-1.5 px-3 sm:px-4">
        <div className="mx-auto max-w-7xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            <span className="truncate">
              100% Prepaid Insured Delivery
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <Link
              href="/track-order"
              className="hidden sm:flex hover:text-slate-950 items-center gap-1 whitespace-nowrap"
            >
              <PackageSearch className="h-3.5 w-3.5" />
              <span>Track Order</span>
            </Link>
            <Link href="/contact" className="hover:text-slate-950 hidden md:inline whitespace-nowrap">
              Help
            </Link>
            <div className="flex items-center gap-1">
              <Globe className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              <select
                aria-label="Select Country and Currency"
                value={`${country}:${currency}`}
                onChange={(e) => {
                  const [c, cur] = e.target.value.split(':');
                  setLocale(c, cur);
                }}
                className="max-w-[125px] sm:max-w-none bg-transparent text-slate-700 font-medium border border-slate-300 rounded px-1.5 py-0.5 text-[11px] focus:outline-none truncate"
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

      {/* Main Search-First Header Row */}
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-3 sm:gap-6">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-1.5 rounded-lg hover:bg-slate-100 text-slate-700"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <img
              src={logoUrl}
              alt={`${brandName} — Crafted For Modern Kitchen`}
              className="h-8 sm:h-10 w-auto max-w-[160px] object-contain"
            />
            <span className="sr-only">{brandName}</span>
          </Link>
        </div>

        {/* Wide Central Search Bar (Desktop & Tablet) */}
        <div className="relative flex-1 max-w-2xl hidden md:block">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={query}
              onFocus={() => setShowSearchDrop(true)}
              onBlur={() => setTimeout(() => setShowSearchDrop(false), 200)}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowSearchDrop(true);
              }}
              placeholder="Try Cookware, Mixer, Appliance or Search by Product Code"
              className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-4 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-[var(--brand-accent,#9f2089)] focus:outline-none"
            />
          </form>
          {renderSuggestionsDropdown()}
        </div>

        {/* Clean Action Icons */}
        <div className="flex items-center gap-1 sm:gap-3 shrink-0">
          {compareIds.length > 0 && (
            <Link
              href="/compare"
              className="relative flex flex-col items-center px-2 py-1 rounded-lg hover:bg-slate-50 text-slate-700"
              title="Compare Products"
            >
              <ArrowLeftRight className="h-5 w-5" />
              <span className="hidden lg:block text-[11px] mt-0.5">Compare</span>
              <span
                className="absolute top-0 right-1 h-4 w-4 rounded-full text-[10px] font-bold text-white flex items-center justify-center"
                style={{ backgroundColor: 'var(--brand-accent, #9f2089)' }}
              >
                {compareIds.length}
              </span>
            </Link>
          )}
          <Link
            href="/account/wishlist"
            className="hidden sm:flex flex-col items-center px-2 py-1 rounded-lg hover:bg-slate-50 text-slate-700"
            title="Wishlist"
          >
            <Heart className="h-5 w-5" />
            <span className="hidden lg:block text-[11px] mt-0.5">Wishlist</span>
          </Link>
          <Link
            href={customer ? '/account' : '/login'}
            className="flex flex-col items-center px-2 py-1 rounded-lg hover:bg-slate-50 text-slate-700"
          >
            <User className="h-5 w-5" />
            <span className="hidden lg:block text-[11px] mt-0.5 truncate max-w-[76px]">
              {customer?.profile?.firstName || 'Profile'}
            </span>
          </Link>
          <Link
            href="/cart"
            data-cart-target="true"
            className="relative flex flex-col items-center px-2.5 py-1 rounded-lg hover:bg-slate-50 text-slate-800 transition-colors group"
          >
            <span
              key={`cart-icon-${cartAnimPulse}`}
              className={cartAnimPulse > 0 ? 'animate-cart-pop inline-flex' : 'inline-flex'}
            >
              <ShoppingCart className="h-5 w-5 transition-transform duration-200 group-hover:scale-110" />
            </span>
            <span className="hidden lg:block text-[11px] mt-0.5">Cart</span>
            <span
              key={`cart-badge-${cartAnimPulse}`}
              className={`absolute -top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center tabular-nums shadow-sm ${
                cartAnimPulse > 0 ? 'animate-cart-pop' : ''
              }`}
              style={{ backgroundColor: 'var(--brand-accent, #9f2089)' }}
            >
              {cart?.itemCount || 0}
            </span>
            {cartAnimPulse > 0 && (
              <span
                key={`cart-plus-${cartAnimPulse}`}
                className="animate-plus-one pointer-events-none absolute -top-3 right-0 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-bold text-white shadow"
              >
                +1
              </span>
            )}
          </Link>
        </div>
      </div>

      {/* Persistent Mobile Search Bar */}
      <div className="md:hidden px-3 pb-2.5">
        <div className="relative">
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
              placeholder="Search products by name or SKU..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-[var(--brand-accent,#9f2089)] focus:outline-none"
            />
          </form>
          {renderSuggestionsDropdown()}
        </div>
      </div>

      {/* Single-Row Meesho-Style Category Navigation Strip */}
      <nav
        aria-label="Store Categories"
        className="border-t border-slate-100 bg-white overflow-x-auto no-scrollbar"
      >
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 flex items-center gap-5 sm:gap-7 h-10 text-xs sm:text-sm font-medium text-slate-700">
          {categoryStrip.map((item) => (
            <Link
              key={`${item.url}-${item.label}`}
              href={item.url}
              className="whitespace-nowrap py-2 border-b-2 border-transparent hover:border-[var(--brand-accent,#9f2089)] hover:text-slate-950 hover:-translate-y-0.5 transition-all duration-200"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </nav>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2 animate-fade-up">
          <div className="grid grid-cols-2 gap-2">
            {categoryStrip.map((item) => (
              <Link
                key={`mob-${item.url}-${item.label}`}
                href={item.url}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/account/wishlist"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              Wishlist
            </Link>
            <Link
              href="/contact"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              Help & Support
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
