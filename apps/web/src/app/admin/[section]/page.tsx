'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { AdminShell, ADMIN_NAV_ITEMS } from '@/components/admin/AdminShell';
import {
  ProductsAdminModule,
  CategoriesAdminModule,
  BrandsAdminModule,
  ReviewsAdminModule,
} from '@/components/admin/modules/CatalogModules';
import {
  InventoryAdminModule,
  WarehousesAdminModule,
  SuppliersAdminModule,
  ShippingAdminModule,
} from '@/components/admin/modules/InventoryShippingModules';
import {
  OrdersAdminModule,
  PaymentsAdminModule,
  RefundsAdminModule,
} from '@/components/admin/modules/OrdersPaymentsModules';
import {
  SeoCommandCentreModule,
  WebsiteManagementModule,
  BlogMediaAdminModule,
} from '@/components/admin/modules/SeoWebsiteModules';
import {
  CustomersCrmAdminModule,
  MarketingAdminModule,
  SupportAdminModule,
} from '@/components/admin/modules/MarketingCrmModules';
import {
  GlobalCommerceAdminModule,
  StaffRbacAdminModule,
  IntegrationsAdminModule,
  SystemSettingsAdminModule,
  SecurityAuditBackupHealthModule,
} from '@/components/admin/modules/EnterpriseSystemModules';
import AdminDashboardPage from '../page';

export default function AdminDynamicSectionPage() {
  const { section } = useParams<{ section: string }>();
  const navMeta = ADMIN_NAV_ITEMS.find((n) => n.key === section);
  const title = navMeta?.label || `Admin: ${section}`;

  const renderSection = () => {
    switch (section) {
      case 'website':
        return <WebsiteManagementModule mode="website" />;
      case 'content':
        return <WebsiteManagementModule mode="content" />;
      case 'seo':
        return <SeoCommandCentreModule />;
      case 'products':
        return <ProductsAdminModule />;
      case 'categories':
        return <CategoriesAdminModule />;
      case 'brands':
        return <BrandsAdminModule />;
      case 'inventory':
        return <InventoryAdminModule />;
      case 'warehouses':
        return <WarehousesAdminModule />;
      case 'suppliers':
        return <SuppliersAdminModule />;
      case 'orders':
        return <OrdersAdminModule />;
      case 'payments':
        return <PaymentsAdminModule showFinance={false} />;
      case 'finance':
        return <PaymentsAdminModule showFinance={true} />;
      case 'refunds':
        return <RefundsAdminModule />;
      case 'shipping':
        return <ShippingAdminModule />;
      case 'customers':
        return <CustomersCrmAdminModule showCrm={false} />;
      case 'crm':
        return <CustomersCrmAdminModule showCrm={true} />;
      case 'marketing':
        return <MarketingAdminModule section="marketing" />;
      case 'coupons':
        return <MarketingAdminModule section="coupons" />;
      case 'promotions':
        return <MarketingAdminModule section="promotions" />;
      case 'loyalty':
        return <MarketingAdminModule section="loyalty" />;
      case 'reviews':
        return <ReviewsAdminModule />;
      case 'support':
        return <SupportAdminModule mode="support" />;
      case 'notifications':
        return <SupportAdminModule mode="notifications" />;
      case 'blog':
        return <BlogMediaAdminModule mode="blog" />;
      case 'media':
        return <BlogMediaAdminModule mode="media" />;
      case 'global-commerce':
        return <GlobalCommerceAdminModule />;
      case 'reports':
        return (
          <div className="space-y-6">
            <SecurityAuditBackupHealthModule mode="reports" />
          </div>
        );
      case 'staff':
        return <StaffRbacAdminModule mode="staff" />;
      case 'roles':
        return <StaffRbacAdminModule mode="roles" />;
      case 'integrations':
        return <IntegrationsAdminModule />;
      case 'security':
        return <SecurityAuditBackupHealthModule mode="security" />;
      case 'settings':
        return <SystemSettingsAdminModule />;
      case 'audit-logs':
        return <SecurityAuditBackupHealthModule mode="audit" />;
      case 'backups':
        return <SecurityAuditBackupHealthModule mode="backups" />;
      case 'health':
        return <SecurityAuditBackupHealthModule mode="health" />;
      default:
        return <SystemSettingsAdminModule />;
    }
  };

  if (section === 'reports') {
    return (
      <AdminShell title={title} subtitle="Enterprise financial exports, order reports, and search analytics">
        <SecurityAuditBackupHealthModule mode="reports" />
      </AdminShell>
    );
  }

  return (
    <AdminShell title={title} subtitle="Centralized single-seller enterprise management module">
      {renderSection()}
    </AdminShell>
  );
}
