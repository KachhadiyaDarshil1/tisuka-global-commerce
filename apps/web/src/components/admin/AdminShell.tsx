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
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { PERMISSIONS } from '@gcp/shared';
import { apiRequest } from '@/lib/api';

export const ADMIN_NAV_ITEMS = [
  // Daily Operations
  { key: 'dashboard', group: 'daily', href: '/admin', label: 'Dashboard', icon: LayoutDashboard, perm: PERMISSIONS.DASHBOARD_VIEW },
  { key: 'orders', group: 'daily', href: '/admin/orders', label: 'Orders', icon: ShoppingCart, perm: PERMISSIONS.ORDERS_VIEW },
  { key: 'products', group: 'daily', href: '/admin/products', label: 'Products', icon: Package, perm: PERMISSIONS.PRODUCTS_VIEW },
  { key: 'categories', group: 'daily', href: '/admin/categories', label: 'Categories', icon: FolderTree, perm: PERMISSIONS.CATEGORIES_MANAGE },
  { key: 'inventory', group: 'daily', href: '/admin/inventory', label: 'Inventory', icon: Boxes, perm: PERMISSIONS.INVENTORY_VIEW },
  { key: 'payments', group: 'daily', href: '/admin/payments', label: 'Payments', icon: CreditCard, perm: PERMISSIONS.PAYMENTS_VIEW },
  { key: 'refunds', group: 'daily', href: '/admin/refunds', label: 'Refunds', icon: RotateCcw, perm: PERMISSIONS.ORDERS_REFUND },
  { key: 'shipping', group: 'daily', href: '/admin/shipping', label: 'Shipping', icon: Truck, perm: PERMISSIONS.SHIPPING_MANAGE },
  { key: 'customers', group: 'daily', href: '/admin/customers', label: 'Customers', icon: Users, perm: PERMISSIONS.CUSTOMERS_VIEW },
  { key: 'support', group: 'daily', href: '/admin/support', label: 'Customer Support', icon: Headphones, perm: PERMISSIONS.SUPPORT_MANAGE },

  // Store Design & Growth
  { key: 'builder', group: 'growth', href: '/admin/builder', label: 'Visual Website Builder', icon: Paintbrush, perm: PERMISSIONS.WEBSITE_EDIT },
  { key: 'website', group: 'growth', href: '/admin/website', label: 'Website Management', icon: Globe, perm: PERMISSIONS.WEBSITE_VIEW },
  { key: 'seo', group: 'growth', href: '/admin/seo', label: 'SEO Command Centre', icon: Search, perm: PERMISSIONS.SEO_VIEW },
  { key: 'brands', group: 'growth', href: '/admin/brands', label: 'Brand Management', icon: Award, perm: PERMISSIONS.BRANDS_MANAGE },
  { key: 'marketing', group: 'growth', href: '/admin/marketing', label: 'Marketing', icon: Megaphone, perm: PERMISSIONS.MARKETING_VIEW },
  { key: 'coupons', group: 'growth', href: '/admin/coupons', label: 'Coupons', icon: Ticket, perm: PERMISSIONS.MARKETING_MANAGE },
  { key: 'promotions', group: 'growth', href: '/admin/promotions', label: 'Promotions', icon: Percent, perm: PERMISSIONS.MARKETING_MANAGE },
  { key: 'loyalty', group: 'growth', href: '/admin/loyalty', label: 'Loyalty', icon: Sparkles, perm: PERMISSIONS.MARKETING_VIEW },
  { key: 'reviews', group: 'growth', href: '/admin/reviews', label: 'Reviews', icon: MessageSquare, perm: PERMISSIONS.REVIEWS_MODERATE },
  { key: 'blog', group: 'growth', href: '/admin/blog', label: 'Blog Management', icon: FileText, perm: PERMISSIONS.BLOG_MANAGE },
  { key: 'content', group: 'growth', href: '/admin/content', label: 'Content Management', icon: Layers, perm: PERMISSIONS.WEBSITE_VIEW },
  { key: 'media', group: 'growth', href: '/admin/media', label: 'Media Library', icon: ImageIcon, perm: PERMISSIONS.MEDIA_MANAGE },
  { key: 'notifications', group: 'growth', href: '/admin/notifications', label: 'Notifications', icon: Bell, perm: PERMISSIONS.MARKETING_MANAGE },
  { key: 'crm', group: 'growth', href: '/admin/crm', label: 'CRM', icon: HeartHandshake, perm: PERMISSIONS.CUSTOMERS_VIEW },

  // System & Enterprise
  { key: 'integrations', group: 'system', href: '/admin/integrations', label: 'Integrations', icon: Plug, perm: PERMISSIONS.INTEGRATIONS_MANAGE },
  { key: 'reports', group: 'system', href: '/admin/reports', label: 'Reports & Analytics', icon: PieChart, perm: PERMISSIONS.REPORTS_VIEW },
  { key: 'finance', group: 'system', href: '/admin/finance', label: 'Financial Management', icon: BarChart3, perm: PERMISSIONS.FINANCE_VIEW },
  { key: 'global-commerce', group: 'system', href: '/admin/global-commerce', label: 'Global Commerce', icon: Coins, perm: PERMISSIONS.GLOBAL_COMMERCE_MANAGE },
  { key: 'warehouses', group: 'system', href: '/admin/warehouses', label: 'Warehouse Management', icon: Warehouse, perm: PERMISSIONS.WAREHOUSES_MANAGE },
  { key: 'suppliers', group: 'system', href: '/admin/suppliers', label: 'Supplier Management', icon: Truck, perm: PERMISSIONS.SUPPLIERS_MANAGE },
  { key: 'staff', group: 'system', href: '/admin/staff', label: 'Staff Management', icon: UserCog, perm: PERMISSIONS.STAFF_MANAGE },
  { key: 'roles', group: 'system', href: '/admin/roles', label: 'Roles & Permissions', icon: Shield, perm: PERMISSIONS.ROLES_MANAGE },
  { key: 'security', group: 'system', href: '/admin/security', label: 'Security Centre', icon: Lock, perm: PERMISSIONS.SECURITY_MANAGE },
  { key: 'settings', group: 'system', href: '/admin/settings', label: 'System Configuration', icon: Settings, perm: PERMISSIONS.SETTINGS_MANAGE },
  { key: 'audit-logs', group: 'system', href: '/admin/audit-logs', label: 'Audit Logs', icon: History, perm: PERMISSIONS.AUDIT_VIEW },
  { key: 'backups', group: 'system', href: '/admin/backups', label: 'Backup Management', icon: DatabaseBackup, perm: PERMISSIONS.BACKUPS_MANAGE },
  { key: 'health', group: 'system', href: '/admin/health', label: 'System Health', icon: Activity, perm: PERMISSIONS.SYSTEM_HEALTH_VIEW },
] as const;

const GROUP_META: { id: 'daily' | 'growth' | 'system'; label: string }[] = [
  { id: 'daily', label: 'Daily Store' },
  { id: 'growth', label: 'Store Design & Growth' },
  { id: 'system', label: 'Settings & System' },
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
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    daily: true,
    growth: false,
    system: false,
  });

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
    const activeItem = ADMIN_NAV_ITEMS.find((item) => item.href === pathname);
    if (activeItem) {
      setOpenGroups((prev) => (prev[activeItem.group] ? prev : { ...prev, [activeItem.group]: true }));
    }
  }, [pathname]);

  const handleLogout = async () => {
    await apiRequest('/admin/auth/logout', { method: 'POST', isAdmin: true }).catch(() => undefined);
    localStorage.removeItem('gcp_admin_jwt');
    router.replace('/admin/login');
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-700 flex items-center justify-center text-sm font-medium">
        Loading Tisuka Admin...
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

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
        />
      )}

      {/* Clean White Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white text-slate-700 flex flex-col shrink-0 h-screen border-r border-slate-200 transition-transform duration-200 lg:sticky lg:top-0 lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Link href="/admin" className="flex items-center gap-2 min-w-0">
              <img
                src="/images/tisuka-logo.png"
                alt="Tisuka"
                className="h-7 w-auto max-w-[130px] object-contain"
              />
              <span className="rounded bg-fuchsia-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#9f2089]">
                Admin
              </span>
            </Link>
            <div className="flex items-center gap-1">
              <Link
                href="/"
                target="_blank"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                title="View Storefront"
              >
                <ExternalLink className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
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
            placeholder="Find a section..."
            className="w-full rounded-lg bg-slate-50 border border-slate-200 px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:bg-white focus:border-[#9f2089] focus:outline-none"
          />
        </div>

        <nav className="flex-1 overflow-y-auto p-2.5 space-y-3">
          {GROUP_META.map((group) => {
            const items = allowedItems.filter((item) => item.group === group.id);
            if (items.length === 0) return null;
            const expanded = q.length > 0 || openGroups[group.id];
            return (
              <div key={group.id} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-700"
                >
                  <span>{group.label}</span>
                  {expanded ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
                {expanded &&
                  items.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href;
                    return (
                      <Link
                        key={item.key}
                        href={item.href}
                        onClick={() => setMobileNavOpen(false)}
                        className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                          active
                            ? 'bg-fuchsia-50 text-[#9f2089] font-semibold'
                            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
              </div>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs bg-slate-50/70">
          <div className="min-w-0">
            <p className="font-semibold text-slate-900 truncate">{admin.fullName}</p>
            <p className="text-[11px] text-slate-500 truncate">{admin.roles?.join(', ')}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-white"
            title="Sign Out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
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
              {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-semibold text-emerald-800">
              Single-Seller • 100% Prepaid
            </span>
            <Link
              href="/admin/settings"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
            >
              Settings
            </Link>
          </div>
        </header>

        <main className="flex-1 min-w-0 overflow-x-hidden p-4 sm:p-6 space-y-5">{children}</main>
      </div>
    </div>
  );
}
