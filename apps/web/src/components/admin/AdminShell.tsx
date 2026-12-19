'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Home,
  Globe,
  Paintbrush,
  Search,
  Package,
  FolderTree,
  Award,
  Boxes,
  Warehouse,
  Truck,
  ShoppingBag,
  CreditCard,
  RotateCcw,
  Users,
  HeartHandshake,
  Megaphone,
  Ticket,
  Percent,
  Sparkles,
  MessageSquare,
  Headphones,
  FileText,
  Layers,
  Image as ImageIcon,
  Coins,
  BarChart3,
  PieChart,
  UserCog,
  Shield,
  Plug,
  Bell,
  Lock,
  Settings,
  History,
  DatabaseBackup,
  Activity,
  ExternalLink,
  LogOut,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { PERMISSIONS } from '@gcp/shared';
import { apiRequest } from '@/lib/api';

export const ADMIN_NAV_ITEMS = [
  // Primary Meesho-Supplier Everyday Tabs
  { key: 'dashboard', group: 'core', href: '/admin', label: 'Home', icon: Home, perm: PERMISSIONS.DASHBOARD_VIEW },
  { key: 'orders', group: 'core', href: '/admin/orders', label: 'Orders', icon: ShoppingBag, perm: PERMISSIONS.ORDERS_VIEW },
  { key: 'refunds', group: 'core', href: '/admin/refunds', label: 'Returns & Refunds', icon: RotateCcw, perm: PERMISSIONS.ORDERS_REFUND },
  { key: 'products', group: 'core', href: '/admin/products', label: 'Catalog / Products', icon: Package, perm: PERMISSIONS.PRODUCTS_VIEW },
  { key: 'inventory', group: 'core', href: '/admin/inventory', label: 'Inventory', icon: Boxes, perm: PERMISSIONS.INVENTORY_VIEW },
  { key: 'payments', group: 'core', href: '/admin/payments', label: 'Payments', icon: CreditCard, perm: PERMISSIONS.PAYMENTS_VIEW },
  { key: 'builder', group: 'core', href: '/admin/builder', label: 'Store Design', icon: Paintbrush, perm: PERMISSIONS.WEBSITE_EDIT },
  { key: 'promotions', group: 'core', href: '/admin/promotions', label: 'Promotions', icon: Percent, perm: PERMISSIONS.MARKETING_MANAGE },
  { key: 'support', group: 'core', href: '/admin/support', label: 'Support', icon: Headphones, perm: PERMISSIONS.SUPPORT_MANAGE },

  // Catalog, Shipping & Growth (under More Tools)
  { key: 'categories', group: 'more', href: '/admin/categories', label: 'Categories', icon: FolderTree, perm: PERMISSIONS.CATEGORIES_MANAGE },
  { key: 'brands', group: 'more', href: '/admin/brands', label: 'Brands', icon: Award, perm: PERMISSIONS.BRANDS_MANAGE },
  { key: 'shipping', group: 'more', href: '/admin/shipping', label: 'Shipping & Couriers', icon: Truck, perm: PERMISSIONS.SHIPPING_MANAGE },
  { key: 'customers', group: 'more', href: '/admin/customers', label: 'Customers', icon: Users, perm: PERMISSIONS.CUSTOMERS_VIEW },
  { key: 'coupons', group: 'more', href: '/admin/coupons', label: 'Coupons', icon: Ticket, perm: PERMISSIONS.MARKETING_MANAGE },
  { key: 'marketing', group: 'more', href: '/admin/marketing', label: 'Campaigns', icon: Megaphone, perm: PERMISSIONS.MARKETING_VIEW },
  { key: 'reviews', group: 'more', href: '/admin/reviews', label: 'Product Reviews', icon: MessageSquare, perm: PERMISSIONS.REVIEWS_MODERATE },
  { key: 'reports', group: 'more', href: '/admin/reports', label: 'Reports', icon: PieChart, perm: PERMISSIONS.REPORTS_VIEW },
  { key: 'integrations', group: 'more', href: '/admin/integrations', label: 'Payment & App Setup', icon: Plug, perm: PERMISSIONS.INTEGRATIONS_MANAGE },
  { key: 'website', group: 'more', href: '/admin/website', label: 'Pages & Menus', icon: Globe, perm: PERMISSIONS.WEBSITE_VIEW },
  { key: 'seo', group: 'more', href: '/admin/seo', label: 'SEO Tools', icon: Search, perm: PERMISSIONS.SEO_VIEW },

  // Advanced System Controls
  { key: 'loyalty', group: 'advanced', href: '/admin/loyalty', label: 'Loyalty Points', icon: Sparkles, perm: PERMISSIONS.MARKETING_VIEW },
  { key: 'crm', group: 'advanced', href: '/admin/crm', label: 'Customer Segments', icon: HeartHandshake, perm: PERMISSIONS.CUSTOMERS_VIEW },
  { key: 'blog', group: 'advanced', href: '/admin/blog', label: 'Blog Posts', icon: FileText, perm: PERMISSIONS.BLOG_MANAGE },
  { key: 'content', group: 'advanced', href: '/admin/content', label: 'Site Content', icon: Layers, perm: PERMISSIONS.WEBSITE_VIEW },
  { key: 'media', group: 'advanced', href: '/admin/media', label: 'Media Library', icon: ImageIcon, perm: PERMISSIONS.MEDIA_MANAGE },
  { key: 'notifications', group: 'advanced', href: '/admin/notifications', label: 'Notifications', icon: Bell, perm: PERMISSIONS.MARKETING_MANAGE },
  { key: 'finance', group: 'advanced', href: '/admin/finance', label: 'Finance & Tax', icon: BarChart3, perm: PERMISSIONS.FINANCE_VIEW },
  { key: 'global-commerce', group: 'advanced', href: '/admin/global-commerce', label: 'Countries & Currencies', icon: Coins, perm: PERMISSIONS.GLOBAL_COMMERCE_MANAGE },
  { key: 'warehouses', group: 'advanced', href: '/admin/warehouses', label: 'Warehouses', icon: Warehouse, perm: PERMISSIONS.WAREHOUSES_MANAGE },
  { key: 'suppliers', group: 'advanced', href: '/admin/suppliers', label: 'Purchase Orders', icon: Truck, perm: PERMISSIONS.SUPPLIERS_MANAGE },
  { key: 'staff', group: 'advanced', href: '/admin/staff', label: 'Staff Accounts', icon: UserCog, perm: PERMISSIONS.STAFF_MANAGE },
  { key: 'roles', group: 'advanced', href: '/admin/roles', label: 'Roles & Permissions', icon: Shield, perm: PERMISSIONS.ROLES_MANAGE },
  { key: 'security', group: 'advanced', href: '/admin/security', label: 'Security & MFA', icon: Lock, perm: PERMISSIONS.SECURITY_MANAGE },
  { key: 'settings', group: 'advanced', href: '/admin/settings', label: 'All Settings', icon: Settings, perm: PERMISSIONS.SETTINGS_MANAGE },
  { key: 'audit-logs', group: 'advanced', href: '/admin/audit-logs', label: 'Activity Logs', icon: History, perm: PERMISSIONS.AUDIT_VIEW },
  { key: 'backups', group: 'advanced', href: '/admin/backups', label: 'Backups', icon: DatabaseBackup, perm: PERMISSIONS.BACKUPS_MANAGE },
  { key: 'health', group: 'advanced', href: '/admin/health', label: 'System Health', icon: Activity, perm: PERMISSIONS.SYSTEM_HEALTH_VIEW },
] as const;

export function AdminShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [admin, setAdmin] = useState<any>(null);
  const [checking, setChecking] = useState(true);
  const [navFilter, setNavFilter] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    apiRequest('/admin/auth/me', { isAdmin: true })
      .then((me) => {
        setAdmin(me);
        setChecking(false);
      })
      .catch(() => {
        setChecking(false);
        router.replace('/admin/login');
      });
  }, [router]);

  useEffect(() => {
    const active = ADMIN_NAV_ITEMS.find((i) => i.href === pathname);
    if (active?.group === 'more') setShowMore(true);
    if (active?.group === 'advanced') {
      setShowMore(true);
      setShowAdvanced(true);
    }
  }, [pathname]);

  const handleLogout = async () => {
    await apiRequest('/admin/auth/logout', { method: 'POST', isAdmin: true }).catch(() => undefined);
    localStorage.removeItem('gcp_admin_jwt');
    router.replace('/admin/login');
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-[#f5f6fa] text-slate-700 flex items-center justify-center text-sm font-medium">
        Loading Tisuka Seller Hub...
      </div>
    );
  }

  if (!admin) return null;

  const isSuperAdmin = (admin.roles || []).includes('SUPER_ADMIN');
  const permSet = new Set<string>(admin.permissions || []);
  const q = navFilter.trim().toLowerCase();

  const allowedItems = ADMIN_NAV_ITEMS.filter((item) => {
    const allowed = isSuperAdmin || !item.perm || permSet.has(item.perm);
    return allowed && (!q || item.label.toLowerCase().includes(q));
  });

  const coreItems = allowedItems.filter((i) => i.group === 'core');
  const moreItems = allowedItems.filter((i) => i.group === 'more');
  const advItems = allowedItems.filter((i) => i.group === 'advanced');

  const renderLink = (item: (typeof ADMIN_NAV_ITEMS)[number]) => {
    const Icon = item.icon;
    const active = pathname === item.href;
    return (
      <Link
        key={item.key}
        href={item.href}
        onClick={() => setMobileNavOpen(false)}
        className={`flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] transition-colors ${
          active
            ? 'bg-white/15 text-white font-semibold border-l-2 border-fuchsia-400'
            : 'text-indigo-100/80 hover:bg-white/10 hover:text-white font-medium'
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="truncate">{item.label}</span>
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-[#f5f6fa] flex pb-16 lg:pb-0">
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
        />
      )}

      {/* Meesho Supplier-Style Deep Indigo Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 bg-[#1e1b4b] text-white flex flex-col shrink-0 h-screen transition-transform duration-200 lg:sticky lg:top-0 lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 border-b border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Link href="/admin" className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center rounded-md bg-white px-2 py-1">
                <img
                  src="/images/tisuka-logo.png"
                  alt="Tisuka"
                  className="h-5 w-auto max-w-[105px] object-contain"
                />
              </span>
              <span className="text-[11px] font-semibold text-fuchsia-300 truncate">
                Seller Hub
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden rounded-lg p-1.5 text-indigo-200 hover:bg-white/10"
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <input
            type="search"
            value={navFilter}
            onChange={(e) => setNavFilter(e.target.value)}
            placeholder="Quick find..."
            className="w-full rounded-lg bg-white/10 border border-white/10 px-3 py-1.5 text-xs text-white placeholder-indigo-200/60 focus:bg-white/15 focus:outline-none"
          />
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
          {coreItems.map(renderLink)}

          {(moreItems.length > 0 || advItems.length > 0) && (
            <div className="pt-2 mt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setShowMore((v) => !v)}
                className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold text-indigo-200 hover:bg-white/10"
              >
                <span>More Tools</span>
                {q.length > 0 || showMore ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </button>

              {(q.length > 0 || showMore) && (
                <div className="mt-1 space-y-0.5 pl-1">
                  {moreItems.map(renderLink)}

                  {advItems.length > 0 && (
                    <div className="pt-1.5">
                      <button
                        type="button"
                        onClick={() => setShowAdvanced((v) => !v)}
                        className="w-full flex items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-300/80 hover:text-white"
                      >
                        <span>System & Admin</span>
                        {q.length > 0 || showAdvanced ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                      </button>
                      {(q.length > 0 || showAdvanced) && (
                        <div className="mt-0.5 space-y-0.5">{advItems.map(renderLink)}</div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-white/10 flex items-center justify-between text-xs bg-black/15">
          <div className="min-w-0">
            <p className="font-semibold text-white truncate">{admin.fullName}</p>
            <p className="text-[11px] text-indigo-200/75 truncate">Tisuka Owner</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="p-2 rounded-lg text-indigo-200 hover:text-white hover:bg-white/10"
            title="Sign Out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden rounded-lg border border-slate-300 p-2 text-slate-700"
              aria-label="Open admin menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900">{title}</h1>
              {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-medium text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Prepaid Checkout Active
            </span>
            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
            >
              <span>View Store</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </header>

        <main className="flex-1 min-w-0 overflow-x-hidden p-4 sm:p-6 space-y-5">{children}</main>
      </div>

      {/* Mobile Bottom Seller Hub Bar */}
      <nav
        aria-label="Mobile Seller Hub Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 grid grid-cols-4 h-16 px-1 shadow-[0_-2px_10px_rgba(0,0,0,0.04)]"
      >
        <Link
          href="/admin"
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            pathname === '/admin' ? 'text-[#9f2089] font-semibold' : 'text-slate-600'
          }`}
        >
          <Home className="h-5 w-5" />
          <span>Home</span>
        </Link>
        <Link
          href="/admin/orders"
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            pathname === '/admin/orders' ? 'text-[#9f2089] font-semibold' : 'text-slate-600'
          }`}
        >
          <ShoppingBag className="h-5 w-5" />
          <span>Orders</span>
        </Link>
        <Link
          href="/admin/products"
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            pathname === '/admin/products' ? 'text-[#9f2089] font-semibold' : 'text-slate-600'
          }`}
        >
          <Package className="h-5 w-5" />
          <span>Catalog</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-slate-600"
        >
          <Menu className="h-5 w-5" />
          <span>Menu</span>
        </button>
      </nav>
    </div>
  );
}
