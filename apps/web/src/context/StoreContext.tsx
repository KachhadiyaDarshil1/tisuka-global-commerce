'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';

export interface StoreContextState {
  country: string;
  currency: string;
  language: string;
  setLocale: (country: string, currency: string, language?: string) => void;
  bootstrap: any;
  commerceContext: any;
  cart: any;
  refreshCart: () => Promise<void>;
  addToCart: (productId: string, variantId?: string, quantity?: number) => Promise<void>;
  updateCartQty: (itemId: string, quantity: number) => Promise<void>;
  applyCoupon: (code: string | null) => Promise<void>;
  customer: any;
  refreshCustomer: () => Promise<void>;
  logoutCustomer: () => Promise<void>;
  compareIds: string[];
  toggleCompare: (productId: string) => void;
  recentIds: string[];
  trackRecent: (productId: string) => void;
  toast: string | null;
  showToast: (msg: string) => void;
}

const StoreContext = createContext<StoreContextState | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [country, setCountry] = useState('IN');
  const [currency, setCurrency] = useState('INR');
  const [language, setLanguage] = useState('en');
  const [bootstrap, setBootstrap] = useState<any>(null);
  const [commerceContext, setCommerceContext] = useState<any>(null);
  const [cart, setCart] = useState<any>(null);
  const [customer, setCustomer] = useState<any>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  useEffect(() => {
    const savedCountry = localStorage.getItem('gcp_country') || 'IN';
    const savedCurrency = localStorage.getItem('gcp_currency') || 'INR';
    const savedLang = localStorage.getItem('gcp_language') || 'en';
    setCountry(savedCountry);
    setCurrency(savedCurrency);
    setLanguage(savedLang);
    try {
      setCompareIds(JSON.parse(localStorage.getItem('gcp_compare') || '[]'));
      setRecentIds(JSON.parse(localStorage.getItem('gcp_recent') || '[]'));
    } catch {
      // ignore
    }
  }, []);

  const refreshCart = useCallback(
    async (c = country, cur = currency) => {
      try {
        const data = await apiRequest(`/cart?country=${c}&currency=${cur}`);
        setCart(data);
      } catch {
        // ignore initial offline error
      }
    },
    [country, currency],
  );

  const refreshCustomer = useCallback(async () => {
    const token = localStorage.getItem('gcp_customer_jwt');
    if (!token) {
      setCustomer(null);
      return;
    }
    try {
      const me = await apiRequest('/me');
      setCustomer(me);
    } catch {
      setCustomer(null);
      localStorage.removeItem('gcp_customer_jwt');
    }
  }, []);

  useEffect(() => {
    apiRequest('/storefront/bootstrap')
      .then((b) => {
        setBootstrap(b);
        if (b?.theme) {
          const root = document.documentElement;
          root.style.setProperty('--brand-primary', b.theme.primaryColor || '#0f172a');
          root.style.setProperty('--brand-accent', b.theme.accentColor || '#b45309');
          root.style.setProperty('--brand-bg', b.theme.backgroundColor || '#fafaf9');
          root.style.setProperty('--brand-surface', b.theme.surfaceColor || '#ffffff');
          root.style.setProperty('--brand-text', b.theme.textColor || '#0f172a');
          root.style.setProperty('--brand-muted', b.theme.mutedTextColor || '#475569');
          if (b.theme.headingFont) {
            root.style.setProperty('--brand-heading-font', b.theme.headingFont);
          }
          if (b.theme.bodyFont) {
            root.style.setProperty('--brand-body-font', b.theme.bodyFont);
          }
        }
      })
      .catch(() => undefined);

    apiRequest(`/commerce/context?country=${country}&currency=${currency}`)
      .then(setCommerceContext)
      .catch(() => undefined);

    refreshCart(country, currency);
    refreshCustomer();
  }, [country, currency, refreshCart, refreshCustomer]);

  const setLocale = (nextCountry: string, nextCurrency: string, nextLang = language) => {
    setCountry(nextCountry);
    setCurrency(nextCurrency);
    setLanguage(nextLang);
    localStorage.setItem('gcp_country', nextCountry);
    localStorage.setItem('gcp_currency', nextCurrency);
    localStorage.setItem('gcp_language', nextLang);
    showToast(`Switched region to ${nextCountry} (${nextCurrency})`);
  };

  const addToCart = async (productId: string, variantId?: string, quantity = 1) => {
    const data = await apiRequest('/cart/items', {
      method: 'POST',
      body: JSON.stringify({
        productId,
        variantId,
        quantity,
        countryCode: country,
        currencyCode: currency,
      }),
    });
    setCart(data);
    showToast('Added to bag');
  };

  const updateCartQty = async (itemId: string, quantity: number) => {
    const data = await apiRequest(`/cart/items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity, countryCode: country, currencyCode: currency }),
    });
    setCart(data);
  };

  const applyCoupon = async (code: string | null) => {
    const data = await apiRequest('/cart/coupon', {
      method: 'POST',
      body: JSON.stringify({ couponCode: code, countryCode: country, currencyCode: currency }),
    });
    setCart(data);
    showToast(code ? `Coupon ${code} applied` : 'Coupon removed');
  };

  const logoutCustomer = async () => {
    await apiRequest('/auth/logout', { method: 'POST' }).catch(() => undefined);
    localStorage.removeItem('gcp_customer_jwt');
    setCustomer(null);
    await refreshCart();
    showToast('Signed out');
  };

  const toggleCompare = (productId: string) => {
    setCompareIds((prev) => {
      const next = prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : prev.length >= 4
          ? [...prev.slice(1), productId]
          : [...prev, productId];
      localStorage.setItem('gcp_compare', JSON.stringify(next));
      return next;
    });
  };

  const trackRecent = (productId: string) => {
    setRecentIds((prev) => {
      const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 8);
      localStorage.setItem('gcp_recent', JSON.stringify(next));
      return next;
    });
  };

  return (
    <StoreContext.Provider
      value={{
        country,
        currency,
        language,
        setLocale,
        bootstrap,
        commerceContext,
        cart,
        refreshCart,
        addToCart,
        updateCartQty,
        applyCoupon,
        customer,
        refreshCustomer,
        logoutCustomer,
        compareIds,
        toggleCompare,
        recentIds,
        trackRecent,
        toast,
        showToast,
      }}
    >
      {children}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl border border-slate-700">
          {toast}
        </div>
      )}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
