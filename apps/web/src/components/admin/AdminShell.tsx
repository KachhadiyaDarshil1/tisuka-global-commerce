'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Globe,
  Paintbrush,
  Search,
  Package,
  FolderTree,
  Award,
  Boxes,
  Warehouse,
  Truck,
  ShoppingCart,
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
} from 'lucide-react';
import { PERMISSIONS } from '@gcp/shared';
import { apiRequest } from '@/lib/api';

export const ADMIN_NAV_ITEMS = [
  { key: 'dashboard', href: '/admin', label: '1. Dashboard', icon: LayoutDashboard, perm: PERMISSIONS.DASHBOARD_VIEW },
  { key: 'website', href: '/admin/website', label: '2. Website Management', icon: Globe, perm: PERMISSIONS.WEBSITE_VIEW },
  { key: 'builder', href: '/admin/builder', label: '3. Visual Website Builder', icon: Paintbrush, perm: PERMISSIONS.WEBSITE_EDIT },
  { key: 'seo', href: '/admin/seo', label: '4. SEO Command Centre', icon: Search, perm: PERMISSIONS.SEO_VIEW },
  { key: 'products', href: '/admin/products', label: '5. Product Management', icon: Package, perm: PERMISSIONS.PRODUCTS_VIEW },
  { key: 'categories', href: '/admin/categories', label: '6. Category Management', icon: FolderTree, perm: PERMISSIONS.CATEGORIES_MANAGE },
  { key: 'brands', href: '/admin/brands', label: '7. Brand Management', icon: Award, perm: PERMISSIONS.BRANDS_MANAGE },
  { key: 'inventory', href: '/admin/inventory', label: '8. Inventory', icon: Boxes, perm: PERMISSIONS.INVENTORY_VIEW },
  { key: 'warehouses', href: '/admin/warehouses', label: '9. Warehouse Management', icon: Warehouse, perm: PERMISSIONS.WAREHOUSES_MANAGE },
  { key: 'suppliers', href: '/admin/suppliers', label: '10. Supplier Management', icon: Truck, perm: PERMISSIONS.SUPPLIERS_MANAGE },
  { key: 'orders', href: '/admin/orders', label: '11. Order Management', icon: ShoppingCart, perm: PERMISSIONS.ORDERS_VIEW },
  { key: 'payments', href: '/admin/payments', label: '12. Payment Management', icon: CreditCard, perm: PERMISSIONS.PAYMENTS_VIEW },
  { key: 'refunds', href: '/admin/refunds', label: '13. Refund Management', icon: RotateCcw, perm: PERMISSIONS.ORDERS_REFUND },
  { key: 'shipping', href: '/admin/shipping', label: '14. Shipping Management', icon: Truck, perm: PERMISSIONS.SHIPPING_MANAGE },
  { key: 'customers', href: '/admin/customers', label: '15. Customer Management', icon: Users, perm: PERMISSIONS.CUSTOMERS_VIEW },
  { key: 'crm', href: '/admin/crm', label: '16. CRM', icon: HeartHandshake, perm: PERMISSIONS.CUSTOMERS_VIEW },
  { key: 'marketing', href: '/admin/marketing', label: '17. Marketing', icon: Megaphone, perm: PERMISSIONS.MARKETING_VIEW },
  { key: 'coupons', href: '/admin/coupons', label: '18. Coupons', icon: Ticket, perm: PERMISSIONS.MARKETING_MANAGE },
  { key: 'promotions', href: '/admin/promotions', label: '19. Promotions', icon: Percent, perm: PERMISSIONS.MARKETING_MANAGE },
  { key: 'loyalty', href: '/admin/loyalty', label: '20. Loyalty', icon: Sparkles, perm: PERMISSIONS.MARKETING_VIEW },
  { key: 'reviews', href: '/admin/reviews', label: '21. Reviews', icon: MessageSquare, perm: PERMISSIONS.REVIEWS_MODERATE },
  { key: 'support', href: '/admin/support', label: '22. Customer Support', icon: Headphones, perm: PERMISSIONS.SUPPORT_MANAGE },
  { key: 'blog', href: '/admin/blog', label: '23. Blog Management', icon: FileText, perm: PERMISSIONS.BLOG_MANAGE },
  { key: 'content', href: '/admin/content', label: '24. Content Management', icon: Layers, perm: PERMISSIONS.WEBSITE_VIEW },
  { key: 'media', href: '/admin/media', label: '25. Media Library', icon: ImageIcon, perm: PERMISSIONS.MEDIA_MANAGE },
  { key: 'global-commerce', href: '/admin/global-commerce', label: '26. Global Commerce', icon: Coins, perm: PERMISSIONS.GLOBAL_COMMERCE_MANAGE },
  { key: 'finance', href: '/admin/finance', label: '27. Financial Management', icon: BarChart3, perm: PERMISSIONS.FINANCE_VIEW },
  { key: 'reports', href: '/admin/reports', label: '28. Reports & Analytics', icon: PieChart, perm: PERMISSIONS.REPORTS_VIEW },
  { key: 'staff', href: '/admin/staff', label: '29. Staff Management', icon: UserCog, perm: PERMISSIONS.STAFF_MANAGE },
  { key: 'roles', href: '/admin/roles', label: '30. Roles & Permissions', icon: Shield, perm: PERMISSIONS.ROLES_MANAGE },
  { key: 'integrations', href: '/admin/integrations', label: '31. Integrations', icon: Plug, perm: PERMISSIONS.INTEGRATIONS_MANAGE },
  { key: 'notifications', href: '/admin/notifications', label: '32. Notifications', icon: Bell, perm: PERMISSIONS.MARKETING_MANAGE },
  { key: 'security', href: '/admin/security', label: '33. Security Centre', icon: Lock, perm: PERMISSIONS.SECURITY_MANAGE },
  { key: 'settings', href: '/admin/settings', label: '34. System Configuration', icon: Settings, perm: PERMISSIONS.SETTINGS_MANAGE },
  { key: 'audit-logs', href: '/admin/audit-logs', label: '35. Audit Logs', icon: History, perm: PERMISSIONS.AUDIT_VIEW },
  { key: 'backups', href: '/admin/backups', label: '36. Backup Management', icon: DatabaseBackup, perm: PERMISSIONS.BACKUPS_MANAGE },
  { key: 'health', href: '/admin/health', label: '37. System Health', icon: Activity, perm: PERMISSIONS.SYSTEM_HEALTH_VIEW },
];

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

  const handleLogout = async () => {
    await apiRequest('/admin/auth/logout', { method: 'POST', isAdmin: true }).catch(() => undefined);
    localStorage.removeItem('gcp_admin_jwt');
    router.replace('/admin/login');
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center text-sm">
        Verifying Super Admin session...
      </div>
    );
  }

  if (!admin) return null;

  const isSuperAdmin = (admin.roles || []).includes('SUPER_ADMIN');
  const permSet = new Set<string>(admin.permissions || []);

  const filteredNav = ADMIN_NAV_ITEMS.filter((item) => {
    const allowed = isSuperAdmin || !item.perm || permSet.has(item.perm);
    return allowed && item.label.toLowerCase().includes(navFilter.toLowerCase());
  });

  return (
    <div className="min-h-screen bg-slate-100 flex">
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-slate-950 text-slate-300 flex flex-col shrink-0 h-screen border-r border-slate-800 transition-transform duration-200 lg:sticky lg:top-0 lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 border-b border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-amber-400 mb-1.5">
                Super Admin Panel
              </p>
              <span className="inline-flex items-center rounded-lg bg-white px-2.5 py-1">
                <img
                  src="/images/tisuka-logo.png"
                  alt="Tisuka"
                  className="h-7 w-auto max-w-[140px] object-contain"
                />
              </span>
              <span className="sr-only font-editorial text-lg font-bold text-white">Tisuka</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Link
                href="/"
                target="_blank"
                className="rounded-lg bg-slate-900 p-2 text-slate-300 hover:text-white border border-slate-700"
                title="Open Live Storefront"
              >
                <ExternalLink className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="lg:hidden rounded-lg bg-slate-900 p-2 text-slate-300 border border-slate-700"
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <input
            type="search"
            value={navFilter}
            onChange={(e) => setNavFilter(e.target.value)}
            placeholder="Filter admin modules..."
            className="w-full rounded-lg bg-slate-900 border border-slate-800 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
          />
        </div>

        <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {filteredNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.key}
                href={item.href}
                onClick={() => setMobileNavOpen(false)}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 flex items-center justify-between text-xs">
          <div className="min-w-0">
            <p className="font-semibold text-white truncate">{admin.fullName}</p>
            <p className="text-[11px] text-slate-400 truncate">{admin.roles?.join(', ')}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-900"
            title="Sign Out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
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
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">{title}</h1>
              {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 font-semibold text-emerald-800">
              Single-Seller • 100% Prepaid Only
            </span>
            <Link
              href="/admin/settings"
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
            >
              Global Settings Search
            </Link>
          </div>
        </header>

        <main className="flex-1 min-w-0 overflow-x-hidden p-4 sm:p-6 space-y-6">{children}</main>
      </div>
    </div>
  );
}
