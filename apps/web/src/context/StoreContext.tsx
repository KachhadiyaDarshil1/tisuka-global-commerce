'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';

export interface CartAnimSource {
  rect?: { left: number; top: number; width: number; height: number };
  imageUrl?: string;
}

interface FlyingCartItem {
  id: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  imageUrl?: string;
}

export interface StoreContextState {
  country: string;
  currency: string;
  language: string;
  setLocale: (country: string, currency: string, language?: string) => void;
  bootstrap: any;
  commerceContext: any;
  cart: any;
  cartAnimPulse: number;
  refreshCart: () => Promise<void>;
  addToCart: (
    productId: string,
    variantId?: string,
    quantity?: number,
    animSource?: CartAnimSource,
  ) => Promise<void>;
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
  const [cartAnimPulse, setCartAnimPulse] = useState(0);
  const [flyingItems, setFlyingItems] = useState<FlyingCartItem[]>([]);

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

  const triggerCartAnimation = useCallback((animSource?: CartAnimSource) => {
    setCartAnimPulse((n) => n + 1);
    if (typeof window === 'undefined' || !animSource?.rect) return;
    const target = document.querySelector('[data-cart-target="true"]') as HTMLElement | null;
    if (!target) return;
    const targetRect = target.getBoundingClientRect();
    const startX = animSource.rect.left + animSource.rect.width / 2 - 20;
    const startY = animSource.rect.top + animSource.rect.height / 2 - 20;
    const endX = targetRect.left + targetRect.width / 2 - 20;
    const endY = targetRect.top + targetRect.height / 2 - 20;
    const id = Date.now() + Math.floor(Math.random() * 10000);
    setFlyingItems((prev) => [
      ...prev.slice(-2),
      {
        id,
        startX,
        startY,
        dx: endX - startX,
        dy: endY - startY,
        imageUrl: animSource.imageUrl,
      },
    ]);
    setTimeout(() => {
      setFlyingItems((prev) => prev.filter((item) => item.id !== id));
    }, 680);
  }, []);

  const addToCart = async (
    productId: string,
    variantId?: string,
    quantity = 1,
    animSource?: CartAnimSource,
  ) => {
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
    triggerCartAnimation(animSource);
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
        cartAnimPulse,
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
      {flyingItems.map((fly) => (
        <div
          key={fly.id}
          aria-hidden="true"
          style={
            {
              left: `${fly.startX}px`,
              top: `${fly.startY}px`,
              '--fly-dx': `${fly.dx}px`,
              '--fly-dy': `${fly.dy}px`,
            } as React.CSSProperties
          }
          className="tisuka-fly-chip fixed z-50 pointer-events-none h-10 w-10 rounded-full overflow-hidden border-2 border-[#9f2089] bg-white shadow-xl flex items-center justify-center"
        >
          {fly.imageUrl ? (
            <img src={fly.imageUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="text-xs font-bold text-[#9f2089]">+1</span>
          )}
        </div>
      ))}
      {toast && (
        <div className="animate-toast-in fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl border border-slate-700">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
          <span>{toast}</span>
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
