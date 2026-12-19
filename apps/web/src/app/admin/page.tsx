'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Circle,
  PackagePlus,
  ShoppingBag,
  AlertTriangle,
  TrendingUp,
  ArrowRight,
  Truck,
  CreditCard,
  Paintbrush,
} from 'lucide-react';
import { formatMoney } from '@gcp/shared';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiRequest } from '@/lib/api';

export default function AdminDashboardPage() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    apiRequest(`/admin/dashboard?days=${days}`, { isAdmin: true })
      .then(setData)
      .catch(() => undefined);
  }, [days]);

  const kpis = data?.kpis;

  return (
    <AdminShell
      title="Home"
      subtitle="Manage your orders, products, stock, and prepaid payouts for Tisuka."
    >
      {!kpis ? (
        <div className="p-8 bg-white rounded-xl border border-slate-200 text-sm text-slate-500">
          Loading your store summary...
        </div>
      ) : (
        <>
          {/* Meesho-Style Get Ready To Sell Strip */}
          <div className="rounded-xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Quick Store Checklist</h2>
                <p className="text-xs text-slate-500">
                  Complete these basics to start receiving prepaid orders on Tisuka.
                </p>
              </div>
              <Link
                href="/admin/products"
                className="rounded-lg bg-[#9f2089] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                + Add Product
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <Link
                href="/admin/products"
                className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:border-[#9f2089] transition-colors"
              >
                {kpis.totalProducts > 0 ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 flex items-center gap-1">
                    <PackagePlus className="h-3.5 w-3.5 text-[#9f2089]" />
                    <span>{kpis.totalProducts > 0 ? `${kpis.totalProducts} Products Live` : 'Add Your First Product'}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Upload images, price & stock</p>
                </div>
              </Link>

              <Link
                href="/admin/integrations"
                className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:border-[#9f2089] transition-colors"
              >
                <CreditCard className="h-4 w-4 text-slate-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">Payment Gateway</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Connect Razorpay / Stripe / PayPal</p>
                </div>
              </Link>

              <Link
                href="/admin/shipping"
                className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:border-[#9f2089] transition-colors"
              >
                <Truck className="h-4 w-4 text-slate-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">Shipping & Delivery</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Set shipping zones & couriers</p>
                </div>
              </Link>

              <Link
                href="/admin/builder"
                className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:border-[#9f2089] transition-colors"
              >
                <Paintbrush className="h-4 w-4 text-slate-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900">Store Design</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Edit banners, theme & menus</p>
                </div>
              </Link>
            </div>
          </div>

          {/* Meesho Supplier To-Do List */}
          <div className="space-y-2.5">
            <h2 className="text-sm font-bold text-slate-900">To-Do List</h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Link
                href="/admin/orders"
                className="rounded-xl bg-white border border-slate-200 p-4 hover:shadow-sm transition-shadow flex items-center justify-between gap-2"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500">Pending Orders</p>
                  <p className="mt-1 text-2xl font-bold text-slate-950 tabular-nums">
                    {kpis.pendingOrders}
                  </p>
                </div>
                <div className="h-9 w-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                  <ShoppingBag className="h-4 w-4" />
                </div>
              </Link>

              <Link
                href="/admin/inventory"
                className="rounded-xl bg-white border border-slate-200 p-4 hover:shadow-sm transition-shadow flex items-center justify-between gap-2"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500">Out of Stock</p>
                  <p className="mt-1 text-2xl font-bold text-rose-600 tabular-nums">
                    {kpis.outOfStockCount}
                  </p>
                </div>
                <div className="h-9 w-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="h-4 w-4" />
                </div>
              </Link>

              <Link
                href="/admin/inventory"
                className="rounded-xl bg-white border border-slate-200 p-4 hover:shadow-sm transition-shadow flex items-center justify-between gap-2"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500">Low Stock</p>
                  <p className="mt-1 text-2xl font-bold text-amber-700 tabular-nums">
                    {kpis.lowStockCount}
                  </p>
                </div>
                <div className="h-9 w-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="h-4 w-4" />
                </div>
              </Link>

              <Link
                href="/admin/orders"
                className="rounded-xl bg-white border border-slate-200 p-4 hover:shadow-sm transition-shadow flex items-center justify-between gap-2"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500">Delivered Orders</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">
                    {kpis.deliveredOrders}
                  </p>
                </div>
                <div className="h-9 w-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <Truck className="h-4 w-4" />
                </div>
              </Link>
            </div>
          </div>

          {/* Clean Business Overview */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Business Insights</h2>
              <div className="flex gap-1.5">
                {[7, 30, 90].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDays(d)}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold border ${
                      days === d
                        ? 'bg-[#1e1b4b] text-white border-[#1e1b4b]'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {d}D
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl bg-white border border-slate-200 p-4">
                <p className="text-xs font-medium text-slate-500">Total Sales</p>
                <p className="mt-1 text-xl font-bold text-slate-950 tabular-nums">
                  {formatMoney(kpis.totalRevenue, 'INR')}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">All-time prepaid revenue</p>
              </div>
              <div className="rounded-xl bg-white border border-slate-200 p-4">
                <p className="text-xs font-medium text-slate-500">Today&apos;s Sales</p>
                <p className="mt-1 text-xl font-bold text-slate-950 tabular-nums">
                  {formatMoney(kpis.todaySales, 'INR')}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">Prepaid orders today</p>
              </div>
              <div className="rounded-xl bg-white border border-slate-200 p-4">
                <p className="text-xs font-medium text-slate-500">Total Orders</p>
                <p className="mt-1 text-xl font-bold text-slate-950 tabular-nums">
                  {kpis.totalOrders}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Avg value {formatMoney(kpis.averageOrderValue, 'INR')}
                </p>
              </div>
              <div className="rounded-xl bg-white border border-slate-200 p-4">
                <p className="text-xs font-medium text-slate-500">Active Products</p>
                <p className="mt-1 text-xl font-bold text-slate-950 tabular-nums">
                  {kpis.totalProducts}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {kpis.totalCustomers} registered customer{kpis.totalCustomers === 1 ? '' : 's'}
                </p>
              </div>
            </div>
          </div>

          {/* Bottom Clean Panels */}
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="rounded-xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <TrendingUp className="h-4 w-4 text-[#9f2089]" />
                  <span>Top Selling Products</span>
                </h3>
                <Link href="/admin/products" className="text-xs font-semibold text-[#9f2089] hover:underline">
                  Manage Catalog →
                </Link>
              </div>
              {(data.bestSelling || []).length === 0 ? (
                <div className="py-6 text-center space-y-2">
                  <p className="text-xs text-slate-500">No product sales recorded yet.</p>
                  <Link
                    href="/admin/products"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#9f2089] hover:underline"
                  >
                    <span>Add your first product</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {(data.bestSelling || []).map((p: any) => (
                    <div key={p.id} className="py-2.5 flex flex-wrap justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800">{p.name} ({p.sku})</span>
                      <span className="font-semibold text-slate-900 tabular-nums">{p.salesCount} sold</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Stock Alerts</h3>
                <Link href="/admin/inventory" className="text-xs font-semibold text-[#9f2089] hover:underline">
                  View Inventory →
                </Link>
              </div>
              {(data.lowStockProducts?.length || 0) + (data.outOfStockProducts?.length || 0) === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-xs text-emerald-700 font-medium">
                    All active products have healthy stock levels.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {[...(data.outOfStockProducts || []), ...(data.lowStockProducts || [])].map((item: any) => (
                    <div key={item.id} className="py-2 flex flex-wrap justify-between gap-2 text-xs">
                      <span className="text-slate-800">{item.product?.name} ({item.product?.sku})</span>
                      <span className="font-semibold text-rose-600">
                        Left: {item.onHand - item.reserved}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </AdminShell>
  );
}
