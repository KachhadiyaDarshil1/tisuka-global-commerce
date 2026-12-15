import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hash, Algorithm } from '@node-rs/argon2';
import {
  ADMIN_ROLES,
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
} from '@gcp/shared';

const prisma = new PrismaClient();

async function hashArgon2id(password: string): Promise<string> {
  return hash(password, {
    algorithm: Algorithm.Argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

async function seedCoreInfrastructure() {
  console.log('Seeding roles & permissions...');
  for (const permKey of ALL_PERMISSIONS) {
    const [mod, action] = permKey.split('.');
    await prisma.permission.upsert({
      where: { key: permKey },
      update: {},
      create: {
        key: permKey,
        module: mod,
        action: action || 'manage',
        description: `Permission to ${action || 'manage'} ${mod}`,
      },
    });
  }

  const allPerms = await prisma.permission.findMany();
  const permByKey = new Map(allPerms.map((p) => [p.key, p.id]));

  for (const slug of ADMIN_ROLES) {
    const role = await prisma.role.upsert({
      where: { slug },
      update: {},
      create: {
        slug,
        name: slug
          .split('_')
          .map((w) => w[0] + w.slice(1).toLowerCase())
          .join(' '),
        description: `Enterprise ${slug} role`,
        isSystem: true,
      },
    });

    const keys = DEFAULT_ROLE_PERMISSIONS[slug] || [];
    for (const key of keys) {
      const permId = permByKey.get(key);
      if (!permId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permId } },
        update: {},
        create: { roleId: role.id, permissionId: permId },
      });
    }
  }

  // Super Admin owner account
  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'owner@aureliaglobal.com';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'SuperAdmin@2026!';
  const superAdminRole = await prisma.role.findUniqueOrThrow({
    where: { slug: 'SUPER_ADMIN' },
  });

  const adminUser = await prisma.adminUser.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      fullName: 'Vikramaditya Rao (Owner)',
      passwordHash: await hashArgon2id(adminPassword),
      isActive: true,
      mfaEnabled: false,
    },
  });

  await prisma.userRole.upsert({
    where: {
      adminUserId_roleId: {
        adminUserId: adminUser.id,
        roleId: superAdminRole.id,
      },
    },
    update: {},
    create: { adminUserId: adminUser.id, roleId: superAdminRole.id },
  });

  // Currencies & Exchange Rates
  console.log('Seeding global currencies, countries, taxes & languages...');
  const currencies = [
    { code: 'INR', name: 'Indian Rupee', symbol: '₹', isBase: true },
    { code: 'USD', name: 'US Dollar', symbol: '$', isBase: false },
    { code: 'EUR', name: 'Euro', symbol: '€', isBase: false },
    { code: 'GBP', name: 'British Pound', symbol: '£', isBase: false },
    { code: 'AED', name: 'UAE Dirham', symbol: 'AED ', isBase: false },
    { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', isBase: false },
  ];
  for (const c of currencies) {
    await prisma.currency.upsert({
      where: { code: c.code },
      update: {},
      create: c,
    });
  }

  const rates = [
    { fromCode: 'INR', toCode: 'INR', rate: '1.000000' },
    { fromCode: 'INR', toCode: 'USD', rate: '0.011900' },
    { fromCode: 'INR', toCode: 'EUR', rate: '0.011000' },
    { fromCode: 'INR', toCode: 'GBP', rate: '0.009400' },
    { fromCode: 'INR', toCode: 'AED', rate: '0.043700' },
    { fromCode: 'INR', toCode: 'SGD', rate: '0.016000' },
  ];
  for (const r of rates) {
    await prisma.currencyRate.upsert({
      where: { fromCode_toCode: { fromCode: r.fromCode, toCode: r.toCode } },
      update: { rate: r.rate },
      create: { ...r, source: 'ECB_REFERENCE' },
    });
  }

  const countries = [
    { code: 'IN', name: 'India', defaultCurrency: 'INR', defaultLanguage: 'en', estimatedDutyRate: '0', phoneCode: '+91' },
    { code: 'US', name: 'United States', defaultCurrency: 'USD', defaultLanguage: 'en', estimatedDutyRate: '5.50', phoneCode: '+1' },
    { code: 'GB', name: 'United Kingdom', defaultCurrency: 'GBP', defaultLanguage: 'en', estimatedDutyRate: '8.00', phoneCode: '+44' },
    { code: 'AE', name: 'United Arab Emirates', defaultCurrency: 'AED', defaultLanguage: 'en', estimatedDutyRate: '5.00', phoneCode: '+971' },
    { code: 'DE', name: 'Germany', defaultCurrency: 'EUR', defaultLanguage: 'de', estimatedDutyRate: '7.50', phoneCode: '+49' },
    { code: 'SG', name: 'Singapore', defaultCurrency: 'SGD', defaultLanguage: 'en', estimatedDutyRate: '0', phoneCode: '+65' },
  ];
  for (const country of countries) {
    await prisma.country.upsert({
      where: { code: country.code },
      update: {},
      create: country,
    });
  }

  const languages = [
    { code: 'en', name: 'English', isDefault: true, isRtl: false },
    { code: 'hi', name: 'हिन्दी (Hindi)', isDefault: false, isRtl: false },
    { code: 'de', name: 'Deutsch', isDefault: false, isRtl: false },
    { code: 'fr', name: 'Français', isDefault: false, isRtl: false },
    { code: 'ar', name: 'العربية', isDefault: false, isRtl: true },
  ];
  for (const lang of languages) {
    await prisma.language.upsert({
      where: { code: lang.code },
      update: {},
      create: lang,
    });
  }

  // Tax zones
  const existingTaxZone = await prisma.taxZone.findFirst({ where: { countryCode: 'IN' } });
  if (!existingTaxZone) {
    const taxZones = [
      { countryCode: 'IN', name: 'India GST', rateName: 'GST 18%', rate: '18.000' },
      { countryCode: 'US', name: 'US Standard Tax', rateName: 'State Tax 8.25%', rate: '8.250' },
      { countryCode: 'GB', name: 'UK VAT', rateName: 'UK VAT 20%', rate: '20.000' },
      { countryCode: 'DE', name: 'Germany VAT', rateName: 'MwSt 19%', rate: '19.000' },
      { countryCode: 'AE', name: 'UAE VAT', rateName: 'VAT 5%', rate: '5.000' },
      { countryCode: 'SG', name: 'Singapore GST', rateName: 'GST 9%', rate: '9.000' },
    ];
    for (const tz of taxZones) {
      const zone = await prisma.taxZone.create({
        data: { name: tz.name, countryCode: tz.countryCode },
      });
      const rule = await prisma.taxRule.create({
        data: { taxZoneId: zone.id, taxClass: 'STANDARD' },
      });
      await prisma.taxRate.create({
        data: { taxRuleId: rule.id, name: tz.rateName, rate: tz.rate },
      });
    }
  }

  // Strictly PREPAID Payment Gateways & Methods (NO COD EVER)
  console.log('Seeding strictly prepaid payment gateways & methods...');
  const gateways = [
    {
      code: 'RAZORPAY',
      name: 'Razorpay Prepaid Checkout',
      isActive: true,
      supportedCountries: ['IN'],
      supportedCurrencies: ['INR'],
      supportedMethods: ['UPI', 'CARD', 'NET_BANKING', 'WALLET'],
      configPublic: { mode: 'sandbox', merchantLabel: 'Aurelia Global India' },
    },
    {
      code: 'CASHFREE',
      name: 'Cashfree Payments',
      isActive: true,
      supportedCountries: ['IN'],
      supportedCurrencies: ['INR'],
      supportedMethods: ['UPI', 'CARD', 'NET_BANKING'],
      configPublic: { mode: 'sandbox' },
    },
    {
      code: 'STRIPE',
      name: 'Stripe Global Payments',
      isActive: true,
      supportedCountries: ['US', 'GB', 'DE', 'AE', 'SG', 'IN'],
      supportedCurrencies: ['USD', 'EUR', 'GBP', 'AED', 'SGD', 'INR'],
      supportedMethods: ['CARD', 'APPLE_PAY', 'GOOGLE_PAY'],
      configPublic: { mode: 'sandbox' },
    },
    {
      code: 'PAYPAL',
      name: 'PayPal Express Checkout',
      isActive: true,
      supportedCountries: ['US', 'GB', 'DE', 'AE', 'SG'],
      supportedCurrencies: ['USD', 'EUR', 'GBP', 'SGD'],
      supportedMethods: ['PAYPAL'],
      configPublic: { mode: 'sandbox' },
    },
  ];
  for (const gw of gateways) {
    await prisma.paymentGateway.upsert({
      where: { code: gw.code },
      update: gw,
      create: gw,
    });
  }

  const methods = [
    {
      code: 'UPI',
      name: 'UPI (GPay, PhonePe, Paytm, BHIM)',
      description: 'Instant zero-fee prepaid UPI verification',
      isPrepaid: true,
      supportedCountries: ['IN'],
      supportedCurrencies: ['INR'],
      gatewayCode: 'RAZORPAY',
      sortOrder: 1,
    },
    {
      code: 'CARD',
      name: 'Credit / Debit Cards (Visa, Mastercard, RuPay, Amex)',
      description: '3D Secure tokenized card checkout',
      isPrepaid: true,
      supportedCountries: ['IN', 'US', 'GB', 'DE', 'AE', 'SG'],
      supportedCurrencies: ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD'],
      gatewayCode: 'STRIPE',
      sortOrder: 2,
    },
    {
      code: 'NET_BANKING',
      name: 'Net Banking (All Major Indian Banks)',
      description: 'Direct prepaid bank authorization',
      isPrepaid: true,
      supportedCountries: ['IN'],
      supportedCurrencies: ['INR'],
      gatewayCode: 'RAZORPAY',
      sortOrder: 3,
    },
    {
      code: 'WALLET',
      name: 'Prepaid Wallets',
      description: 'Amazon Pay, PhonePe Wallet, Mobikwik',
      isPrepaid: true,
      supportedCountries: ['IN'],
      supportedCurrencies: ['INR'],
      gatewayCode: 'CASHFREE',
      sortOrder: 4,
    },
    {
      code: 'APPLE_PAY',
      name: 'Apple Pay',
      description: 'One-tap biometric prepaid checkout',
      isPrepaid: true,
      supportedCountries: ['US', 'GB', 'DE', 'AE', 'SG'],
      supportedCurrencies: ['USD', 'EUR', 'GBP', 'AED', 'SGD'],
      gatewayCode: 'STRIPE',
      sortOrder: 5,
    },
    {
      code: 'GOOGLE_PAY',
      name: 'Google Pay (International)',
      description: 'Fast prepaid checkout via Google Pay',
      isPrepaid: true,
      supportedCountries: ['US', 'GB', 'DE', 'SG'],
      supportedCurrencies: ['USD', 'EUR', 'GBP', 'SGD'],
      gatewayCode: 'STRIPE',
      sortOrder: 6,
    },
    {
      code: 'PAYPAL',
      name: 'PayPal',
      description: 'Global buyer-protected prepaid checkout',
      isPrepaid: true,
      supportedCountries: ['US', 'GB', 'DE', 'AE', 'SG'],
      supportedCurrencies: ['USD', 'EUR', 'GBP', 'SGD'],
      gatewayCode: 'PAYPAL',
      sortOrder: 7,
    },
  ];
  for (const m of methods) {
    await prisma.paymentMethod.upsert({
      where: { code: m.code },
      update: m,
      create: m,
    });
  }

  // Shipping Carriers, Zones & Rates
  const carriers = [
    { code: 'SHIPROCKET', name: 'Shiprocket Express (India)', isDomestic: true, isIntl: false, trackingUrl: 'https://shiprocket.co/tracking/' },
    { code: 'DHL_EXPRESS', name: 'DHL Express Worldwide', isDomestic: false, isIntl: true, trackingUrl: 'https://www.dhl.com/en/express/tracking.html?AWB=' },
    { code: 'FEDEX', name: 'FedEx International Priority', isDomestic: true, isIntl: true, trackingUrl: 'https://www.fedex.com/fedextrack/?trknbr=' },
  ];
  for (const c of carriers) {
    await prisma.shippingCarrier.upsert({
      where: { code: c.code },
      update: {},
      create: c,
    });
  }

  const existingZone = await prisma.shippingZone.findFirst();
  if (!existingZone) {
    const shiprocket = await prisma.shippingCarrier.findUniqueOrThrow({ where: { code: 'SHIPROCKET' } });
    const dhl = await prisma.shippingCarrier.findUniqueOrThrow({ where: { code: 'DHL_EXPRESS' } });

    const domZone = await prisma.shippingZone.create({
      data: { name: 'India Domestic', countries: ['IN'] },
    });
    const intlZone = await prisma.shippingZone.create({
      data: { name: 'Global International', countries: ['US', 'GB', 'DE', 'AE', 'SG'] },
    });

    const stdDom = await prisma.shippingMethod.create({
      data: { carrierId: shiprocket.id, code: 'IN_STANDARD', name: 'Standard Insured Air (2-4 Days)', minDays: 2, maxDays: 4 },
    });
    const expDom = await prisma.shippingMethod.create({
      data: { carrierId: shiprocket.id, code: 'IN_EXPRESS', name: 'Priority Next-Day Air (1-2 Days)', minDays: 1, maxDays: 2 },
    });
    const intlExp = await prisma.shippingMethod.create({
      data: { carrierId: dhl.id, code: 'INTL_DHL', name: 'DHL Express International (3-6 Days)', minDays: 3, maxDays: 6 },
    });

    await prisma.shippingRate.createMany({
      data: [
        { zoneId: domZone.id, methodId: stdDom.id, baseRate: '99.00', perKgRate: '40.00', freeAboveAmount: '2999.00', currencyCode: 'INR' },
        { zoneId: domZone.id, methodId: expDom.id, baseRate: '249.00', perKgRate: '80.00', freeAboveAmount: null, currencyCode: 'INR' },
        { zoneId: intlZone.id, methodId: intlExp.id, baseRate: '1850.00', perKgRate: '650.00', freeAboveAmount: '25000.00', currencyCode: 'INR' },
      ],
    });
  }

  // Warehouses & Suppliers
  const blrWarehouse = await prisma.warehouse.upsert({
    where: { code: 'BLR-01' },
    update: {},
    create: {
      code: 'BLR-01',
      name: 'Bengaluru Flagship Fulfillment Hub',
      countryCode: 'IN',
      state: 'Karnataka',
      city: 'Bengaluru',
      address: 'Plot 42, Indiranagar Logistics Park, HAL 2nd Stage',
      postalCode: '560038',
      isDefault: true,
    },
  });

  await prisma.warehouse.upsert({
    where: { code: 'BOM-01' },
    update: {},
    create: {
      code: 'BOM-01',
      name: 'Mumbai International Gateway Hub',
      countryCode: 'IN',
      state: 'Maharashtra',
      city: 'Mumbai',
      address: 'Unit 18, Bhiwandi Air Cargo Complex',
      postalCode: '421302',
      isDefault: false,
    },
  });

  await prisma.supplier.upsert({
    where: { code: 'SUP-AUR-01' },
    update: {},
    create: {
      code: 'SUP-AUR-01',
      name: 'Aurelia Precision Manufacturing Pvt Ltd',
      contactName: 'Ananya Deshmukh',
      email: 'supply@aureliaglobal.com',
      phone: '+91-80-4092-8810',
      countryCode: 'IN',
      address: 'Peenya Industrial Area Phase II, Bengaluru',
      leadTimeDays: 5,
    },
  });

  // Return reasons
  const reasons = [
    { code: 'DEFECTIVE', label: 'Product arrived damaged or defective' },
    { code: 'WRONG_ITEM', label: 'Received wrong item or variant' },
    { code: 'SIZE_FIT', label: 'Size or fit not as expected' },
    { code: 'NOT_AS_DESCRIBED', label: 'Product does not match specifications' },
  ];
  for (const r of reasons) {
    await prisma.returnReason.upsert({
      where: { code: r.code },
      update: {},
      create: r,
    });
  }

  // Integrations (Pending credentials until configured by Super Admin)
  const integrations = [
    { code: 'RAZORPAY', name: 'Razorpay Payment Gateway', category: 'PAYMENT', isEnabled: false, status: 'PENDING_CREDENTIALS' },
    { code: 'CASHFREE', name: 'Cashfree Payments', category: 'PAYMENT', isEnabled: false, status: 'PENDING_CREDENTIALS' },
    { code: 'STRIPE', name: 'Stripe Global', category: 'PAYMENT', isEnabled: false, status: 'PENDING_CREDENTIALS' },
    { code: 'PAYPAL', name: 'PayPal Commerce', category: 'PAYMENT', isEnabled: false, status: 'PENDING_CREDENTIALS' },
    { code: 'SHIPROCKET', name: 'Shiprocket Logistics', category: 'SHIPPING', isEnabled: false, status: 'PENDING_CREDENTIALS' },
    { code: 'DHL_EXPRESS', name: 'DHL Express International', category: 'SHIPPING', isEnabled: false, status: 'PENDING_CREDENTIALS' },
    { code: 'SMTP', name: 'Transactional SMTP Relay', category: 'COMMUNICATION', isEnabled: false, status: 'PENDING_CREDENTIALS' },
    { code: 'WHATSAPP', name: 'WhatsApp Business Cloud API', category: 'COMMUNICATION', isEnabled: false, status: 'PENDING_CREDENTIALS' },
    { code: 'GA4', name: 'Google Analytics 4', category: 'ANALYTICS', isEnabled: false, status: 'PENDING_CREDENTIALS' },
    { code: 'GSC', name: 'Google Search Console', category: 'ANALYTICS', isEnabled: false, status: 'PENDING_CREDENTIALS' },
    { code: 'META_PIXEL', name: 'Meta Conversions API & Pixel', category: 'ANALYTICS', isEnabled: false, status: 'PENDING_CREDENTIALS' },
    { code: 'GOOGLE_ADS', name: 'Google Ads Conversion Tracking', category: 'ANALYTICS', isEnabled: false, status: 'PENDING_CREDENTIALS' },
    { code: 'OBJECT_STORAGE', name: 'S3 / R2 Cloud Object Storage', category: 'STORAGE', isEnabled: false, status: 'PENDING_CREDENTIALS' },
  ];
  for (const integ of integrations) {
    await prisma.integration.upsert({
      where: { code: integ.code },
      update: {},
      create: integ,
    });
  }

  // Global Website Settings (searchable DB-driven configs)
  const settings = [
    { key: 'store.name', category: 'GENERAL', name: 'Storefront Brand Name', description: 'Primary brand name displayed across storefront, emails, and invoices.', value: 'Tisuka' },
    { key: 'store.tagline', category: 'GENERAL', name: 'Brand Tagline', description: 'Short positioning tagline shown in header/footer.', value: 'Crafted For Modern Kitchen' },
    { key: 'store.support_email', category: 'SUPPORT', name: 'Customer Support Email', description: 'Official support contact email displayed on policy and help pages.', value: 'concierge@aureliaglobal.com' },
    { key: 'store.support_phone', category: 'SUPPORT', name: 'Support Helpline', description: 'Global customer care phone number.', value: '+91 80 4568 9200' },
    { key: 'checkout.prepaid_only', category: 'PAYMENT', name: 'Prepaid-Only Enforcement', description: 'Enforces 100% prepaid checkout across all regions. COD is permanently disabled.', value: true },
    { key: 'checkout.reservation_minutes', category: 'INVENTORY', name: 'Checkout Stock Reservation Window (Minutes)', description: 'Minutes inventory is held during prepaid payment processing.', value: 15 },
    { key: 'store.maintenance_mode', category: 'SYSTEM', name: 'Maintenance Mode', description: 'Put public storefront into maintenance mode while keeping Super Admin active.', value: false },
    { key: 'shipping.free_domestic_threshold_inr', category: 'SHIPPING', name: 'Free Domestic Shipping Threshold (INR)', description: 'Orders above this INR value qualify for complimentary domestic air shipping.', value: 2999 },
    { key: 'returns.default_window_days', category: 'ORDERS', name: 'Default Return Window (Days)', description: 'Standard number of days after delivery for eligible returns.', value: 14 },
    { key: 'loyalty.points_per_100_inr', category: 'MARKETING', name: 'Loyalty Points Earn Rate', description: 'Points awarded per ₹100 spent on verified prepaid orders.', value: 5 },
  ];
  for (const s of settings) {
    await prisma.websiteSetting.upsert({
      where: { key: s.key },
      update: {},
      create: s,
    });
  }

  // SEO Settings
  const existingSeo = await prisma.seoSetting.findFirst();
  if (!existingSeo) {
    await prisma.seoSetting.create({
      data: {
        siteTitle: 'Tisuka — Crafted For Modern Kitchen',
        titleTemplate: '%s | Tisuka',
        defaultDescription:
          'Tisuka — Crafted For Modern Kitchen. Single-seller global store for kitchenware and precision essentials with 100% insured prepaid delivery worldwide.',
        canonicalDomain: 'https://aureliaglobal.com',
        robotsTxt:
          'User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\nDisallow: /checkout\nDisallow: /account\nSitemap: https://aureliaglobal.com/sitemap.xml\n',
        breadcrumbsEnabled: true,
        organizationSchema: {
          '@context': 'https://schema.org',
          '@type': 'Organization',
          name: 'Tisuka',
          url: 'https://aureliaglobal.com',
        },
      },
    });
  }

  // Active Theme
  const existingTheme = await prisma.theme.findFirst({ where: { isActive: true } });
  if (!existingTheme) {
    await prisma.theme.create({
      data: {
        name: 'Tisuka Modern Kitchen Light',
        isActive: true,
        tokens: {
          brandName: 'Tisuka',
          logoUrl: '/images/tisuka-logo.png',
          primaryColor: '#0f172a',
          accentColor: '#b45309',
          backgroundColor: '#fafaf9',
          surfaceColor: '#ffffff',
          textColor: '#0f172a',
          mutedTextColor: '#475569',
          headingFont: 'Playfair Display, Georgia, serif',
          bodyFont: 'Plus Jakarta Sans, Inter, system-ui, sans-serif',
          borderRadius: 'md',
          buttonStyle: 'solid',
          productCardStyle: 'elevated',
          imageRatio: '4:5',
          headerSticky: true,
          animationsEnabled: true,
        },
      },
    });
  }

  return { blrWarehouse, adminUser };
}

async function seedSampleCatalogAndStorefront(blrWarehouseId: string) {
  console.log('Seeding realistic sample catalog & dynamic storefront (dev/staging)...');

  // Brands
  const brandData = [
    { name: 'Aurelia Atelier', slug: 'aurelia-atelier', countryCode: 'IN', isFeatured: true, description: 'Flagship signature hardware and fine leather goods crafted in Bengaluru.' },
    { name: 'Kinetix Acoustics', slug: 'kinetix-acoustics', countryCode: 'DE', isFeatured: true, description: 'Reference-grade planar magnetic headphones and studio monitors.' },
    { name: 'Chronos Lab', slug: 'chronos-lab', countryCode: 'IN', isFeatured: true, description: 'Sapphire-crystal automatic and solar field timepieces.' },
    { name: 'Lumina Living', slug: 'lumina-living', countryCode: 'GB', isFeatured: true, description: 'Architectural brass task lamps and smart ambient lighting.' },
    { name: 'Nomad Craft', slug: 'nomad-craft', countryCode: 'IN', isFeatured: true, description: 'Full-grain vegetable-tanned travel bags and modular organizers.' },
  ];
  const brands: Record<string, any> = {};
  for (const b of brandData) {
    brands[b.slug] = await prisma.brand.upsert({
      where: { slug: b.slug },
      update: {},
      create: { ...b, logoUrl: `/images/brands/${b.slug}.svg` },
    });
  }

  // Categories + Subcategories
  const categoryData = [
    { name: 'Audio & Acoustics', slug: 'audio-acoustics', isFeatured: true, sortOrder: 1, imageUrl: '/images/categories/audio.svg', description: 'Studio headphones, DAC amplifiers, and wireless speakers.' },
    { name: 'Timepieces', slug: 'timepieces', isFeatured: true, sortOrder: 2, imageUrl: '/images/categories/timepieces.svg', description: 'Precision mechanical and solar chronographs.' },
    { name: 'Carry & Travel', slug: 'carry-travel', isFeatured: true, sortOrder: 3, imageUrl: '/images/categories/travel.svg', description: 'Full-grain leather weekender bags, backpacks, and tech folios.' },
    { name: 'Desk & Studio', slug: 'desk-studio', isFeatured: true, sortOrder: 4, imageUrl: '/images/categories/desk.svg', description: 'Machined aluminum stands, mechanical keyboards, and lighting.' },
    { name: 'Smart Home', slug: 'smart-home', isFeatured: true, sortOrder: 5, imageUrl: '/images/categories/smarthome.svg', description: 'Architectural lighting and acoustic air purifiers.' },
    { name: 'Curated Bundles', slug: 'curated-bundles', isFeatured: true, sortOrder: 6, imageUrl: '/images/categories/bundles.svg', description: 'Paired essentials with exclusive bundle savings.' },
  ];
  const categories: Record<string, any> = {};
  for (const c of categoryData) {
    categories[c.slug] = await prisma.category.upsert({
      where: { slug: c.slug },
      update: {},
      create: c,
    });
  }

  // Subcategories
  const subCategories = [
    { name: 'Wireless ANC Headphones', slug: 'wireless-anc-headphones', parentSlug: 'audio-acoustics' },
    { name: 'Hi-Res DACs & Amps', slug: 'hi-res-dacs', parentSlug: 'audio-acoustics' },
    { name: 'Automatic Watches', slug: 'automatic-watches', parentSlug: 'timepieces' },
    { name: 'Leather Weekenders', slug: 'leather-weekenders', parentSlug: 'carry-travel' },
  ];
  for (const sc of subCategories) {
    categories[sc.slug] = await prisma.category.upsert({
      where: { slug: sc.slug },
      update: {},
      create: {
        name: sc.name,
        slug: sc.slug,
        parentId: categories[sc.parentSlug].id,
        description: `${sc.name} collection`,
      },
    });
  }

  // Products
  const productsInput = [
    {
      sku: 'AUR-KNX-001',
      name: 'Kinetix Reference ANC Studio Headphones',
      slug: 'kinetix-reference-anc-headphones',
      brandSlug: 'kinetix-acoustics',
      categorySlug: 'audio-acoustics',
      subCategorySlug: 'wireless-anc-headphones',
      basePrice: '18999.00',
      mrp: '24999.00',
      isFeatured: true,
      isBestSeller: true,
      isTrending: true,
      badgeText: 'Best Seller',
      image: '/images/products/headphones-obsidian.svg',
      shortDescription: '40mm beryllium drivers, adaptive hybrid ANC, 48-hour battery, lossless USB-C DAC mode.',
      description: 'Engineered for mastering studios and long-haul flights alike. The Kinetix Reference ANC pairs custom 40mm beryllium-coated dynamic drivers with six-mic adaptive noise cancellation and hand-stitched lambskin memory foam earpads.',
      specs: { Driver: '40mm Beryllium Dynamic', Battery: '48h ANC On / 65h Off', Codec: 'LDAC, aptX Adaptive, AAC', Connectivity: 'Bluetooth 5.4 + USB-C Lossless', Weight: '268g' },
      warrantyText: '2-Year Global Manufacturer Warranty',
      variants: [
        { sku: 'AUR-KNX-001-OBS', title: 'Obsidian Matte', attributes: { color: 'Obsidian', material: 'Anodized Aluminum' }, price: '18999.00', mrp: '24999.00', isDefault: true },
        { sku: 'AUR-KNX-001-SLV', title: 'Brushed Titanium', attributes: { color: 'Titanium', material: 'Anodized Aluminum' }, price: '19499.00', mrp: '24999.00', isDefault: false },
      ],
    },
    {
      sku: 'AUR-CHR-002',
      name: 'Chronos Meridian Sapphire Automatic 40mm',
      slug: 'chronos-meridian-sapphire-automatic-40mm',
      brandSlug: 'chronos-lab',
      categorySlug: 'timepieces',
      subCategorySlug: 'automatic-watches',
      basePrice: '32500.00',
      mrp: '38900.00',
      isFeatured: true,
      isBestSeller: true,
      isNewArrival: true,
      badgeText: 'Limited Edition',
      image: '/images/products/watch-meridian.svg',
      shortDescription: 'Miyota 9015 high-beat automatic movement, domed AR sapphire, 100m water resistance.',
      description: 'Housed in brushed 316L surgical steel, the Chronos Meridian blends minimalist Bauhaus dial geometry with Swiss Super-LumiNova indices and an exhibition sapphire caseback.',
      specs: { Movement: '28,800 vph Automatic (42h reserve)', Crystal: 'Domed Sapphire w/ AR', Case: '40mm x 10.2mm 316L Steel', WaterResistance: '10 ATM / 100m', Strap: 'Quick-Release Italian Calfskin' },
      warrantyText: '3-Year International Movement Warranty',
      variants: [
        { sku: 'AUR-CHR-002-NVY', title: 'Midnight Dial / Tan Leather', attributes: { color: 'Midnight Blue', size: '40mm' }, price: '32500.00', mrp: '38900.00', isDefault: true },
        { sku: 'AUR-CHR-002-BLK', title: 'Charcoal Dial / Steel Bracelet', attributes: { color: 'Charcoal', size: '40mm' }, price: '34500.00', mrp: '40900.00', isDefault: false },
      ],
    },
    {
      sku: 'AUR-NMD-003',
      name: 'Nomad Heritage Full-Grain Leather Weekender',
      slug: 'nomad-heritage-full-grain-leather-weekender',
      brandSlug: 'nomad-craft',
      categorySlug: 'carry-travel',
      subCategorySlug: 'leather-weekenders',
      basePrice: '14999.00',
      mrp: '19500.00',
      isFeatured: true,
      isBestSeller: true,
      badgeText: 'Handcrafted',
      image: '/images/products/weekender-leather.svg',
      shortDescription: '42L cabin-approved duffle in vegetable-tanned buffalo leather with YKK Excella brass zippers.',
      description: 'Designed for 3-to-5 day international trips. Fits overhead cabins worldwide, includes a padded 16-inch laptop sleeve, waterproof waxed-canvas lining, and solid cast brass hardware.',
      specs: { Capacity: '42 Liters (Cabin Compliant)', Material: 'Full-Grain Vegetable-Tanned Leather', Hardware: 'Solid Brass YKK Excella', Dimensions: '53 x 28 x 26 cm', Weight: '1.65 kg' },
      warrantyText: '5-Year Craftsmanship Guarantee',
      variants: [
        { sku: 'AUR-NMD-003-COG', title: 'Cognac Saddle', attributes: { color: 'Cognac', material: 'Full-Grain Leather' }, price: '14999.00', mrp: '19500.00', isDefault: true },
        { sku: 'AUR-NMD-003-ESP', title: 'Espresso Dark', attributes: { color: 'Espresso', material: 'Full-Grain Leather' }, price: '14999.00', mrp: '19500.00', isDefault: false },
      ],
    },
    {
      sku: 'AUR-LUM-004',
      name: 'Lumina Solis Architectural Brass Desk Lamp',
      slug: 'lumina-solis-architectural-brass-desk-lamp',
      brandSlug: 'lumina-living',
      categorySlug: 'desk-studio',
      basePrice: '9499.00',
      mrp: '12499.00',
      isFeatured: true,
      isNewArrival: true,
      isTrending: true,
      badgeText: 'New Arrival',
      image: '/images/products/lamp-brass.svg',
      shortDescription: 'CRI 97+ flicker-free optical LED, stepless brass dimmer, 2700K–5000K warm-to-daylight.',
      description: 'Precision CNC-milled solid brass and matte aluminum task lamp engineered for glare-free desk illumination with an ambient circadian memory preset.',
      specs: { CRI: '97+ Ra Studio Grade', ColorTemp: '2700K – 5000K Stepless', Output: '1100 Lumens', Power: 'USB-C PD / Universal 100-240V', Material: 'CNC Brass & Aluminum' },
      warrantyText: '2-Year Replacement Warranty',
      variants: [
        { sku: 'AUR-LUM-004-BRS', title: 'Satin Brass / Matte Black', attributes: { color: 'Brass', material: 'CNC Brass' }, price: '9499.00', mrp: '12499.00', isDefault: true },
      ],
    },
    {
      sku: 'AUR-ATL-005',
      name: 'Aurelia Tactile 75% CNC Aluminum Mechanical Keyboard',
      slug: 'aurelia-tactile-75-cnc-mechanical-keyboard',
      brandSlug: 'aurelia-atelier',
      categorySlug: 'desk-studio',
      basePrice: '12999.00',
      mrp: '15999.00',
      isFeatured: true,
      isTrending: true,
      badgeText: 'Top Rated',
      image: '/images/products/keyboard-cnc.svg',
      shortDescription: 'Gasket-mounted 6063 aluminum chassis, hot-swappable tactile switches, tri-mode wireless.',
      description: 'Built for writers, engineers, and studio creators. Features acoustic Poron dampening, dye-sub PBT keycaps, QMK/VIA programmability, and seamless switching across 4 devices.',
      specs: { Layout: '75% Compact (84 Keys)', Mount: 'Silicone Gasket Mount', Connectivity: '2.4GHz / Bluetooth 5.3 / USB-C', Battery: '4000 mAh', Firmware: 'QMK / VIA Open' },
      warrantyText: '2-Year Hardware Warranty',
      variants: [
        { sku: 'AUR-ATL-005-GRY', title: 'Space Slate / Tactile Brown', attributes: { color: 'Slate', material: '6063 Aluminum' }, price: '12999.00', mrp: '15999.00', isDefault: true },
      ],
    },
    {
      sku: 'AUR-KNX-006',
      name: 'Kinetix Pulse Portable Hi-Res DAC & Headphone Amp',
      slug: 'kinetix-pulse-portable-hi-res-dac',
      brandSlug: 'kinetix-acoustics',
      categorySlug: 'audio-acoustics',
      subCategorySlug: 'hi-res-dacs',
      basePrice: '6999.00',
      mrp: '8999.00',
      isNewArrival: true,
      image: '/images/products/dac-amp.svg',
      shortDescription: 'Dual ESS Sabre DAC chips, 4.4mm balanced + 3.5mm output, DSD256 & 32-bit/384kHz PCM.',
      description: 'Pocket-sized audiophile reference amplifier capable of driving 300-ohm studio headphones cleanly from any laptop or smartphone.',
      specs: { DAC: 'Dual ESS ES9039Q2M', Outputs: '3.5mm SE + 4.4mm Balanced', Power: '480mW @ 32 Ohms', Chassis: 'Bead-blasted Titanium Alloy' },
      warrantyText: '2-Year Global Warranty',
      variants: [
        { sku: 'AUR-KNX-006-TIT', title: 'Titanium Grey', attributes: { color: 'Titanium' }, price: '6999.00', mrp: '8999.00', isDefault: true },
      ],
    },
    {
      sku: 'AUR-LUM-007',
      name: 'Lumina Aero Smart HEPA-13 Acoustic Air Purifier',
      slug: 'lumina-aero-smart-hepa-13-air-purifier',
      brandSlug: 'lumina-living',
      categorySlug: 'smart-home',
      basePrice: '16499.00',
      mrp: '21999.00',
      isFeatured: true,
      badgeText: 'Save 25%',
      image: '/images/products/purifier-aero.svg',
      shortDescription: 'Medical-grade H13 True HEPA + activated carbon, whisper-quiet 21dB sleep mode, Matter/HomeKit.',
      description: 'Designed with an architectural woven acoustic sleeve, the Lumina Aero purifies 450 sq ft in 18 minutes while monitoring PM2.5 and VOC levels in real time.',
      specs: { CADR: '380 m³/h', Filtration: '360° True HEPA H13 + Carbon', Noise: '21 dB(A) Night Mode', Smart: 'Matter, Apple Home, Wi-Fi App' },
      warrantyText: '2-Year Motor & Sensor Warranty',
      variants: [
        { sku: 'AUR-LUM-007-SND', title: 'Warm Sand Fabric', attributes: { color: 'Sand' }, price: '16499.00', mrp: '21999.00', isDefault: true },
      ],
    },
    {
      sku: 'AUR-NMD-008',
      name: 'Nomad Tech Folio & Passport Organizer',
      slug: 'nomad-tech-folio-passport-organizer',
      brandSlug: 'nomad-craft',
      categorySlug: 'carry-travel',
      basePrice: '4499.00',
      mrp: '5999.00',
      isBestSeller: true,
      image: '/images/products/tech-folio.svg',
      shortDescription: 'RFID-shielded leather organizer for cables, GaN chargers, SSDs, Apple Pencil & 2 passports.',
      description: 'Keep cables, adapters, boarding passes, and cards neatly compartmentalized inside a slim pebbled-leather zippered folio.',
      specs: { Material: 'Pebbled Full-Grain Leather', Protection: 'RFID Shielded Lining', Dimensions: '24 x 14 x 4.5 cm' },
      warrantyText: '3-Year Warranty',
      variants: [
        { sku: 'AUR-NMD-008-BLK', title: 'Jet Black', attributes: { color: 'Black' }, price: '4499.00', mrp: '5999.00', isDefault: true },
      ],
    },
  ];

  const createdProducts: any[] = [];
  for (const p of productsInput) {
    const product = await prisma.product.upsert({
      where: { sku: p.sku },
      update: {},
      create: {
        sku: p.sku,
        name: p.name,
        slug: p.slug,
        shortDescription: p.shortDescription,
        description: p.description,
        specifications: p.specs,
        brandId: brands[p.brandSlug].id,
        status: 'ACTIVE',
        productType: 'CONFIGURABLE',
        basePrice: p.basePrice,
        mrp: p.mrp,
        currencyCode: 'INR',
        warrantyText: p.warrantyText,
        isFeatured: Boolean(p.isFeatured),
        isBestSeller: Boolean(p.isBestSeller),
        isNewArrival: Boolean(p.isNewArrival),
        isTrending: Boolean(p.isTrending),
        badgeText: p.badgeText,
        seoTitle: `${p.name} | Buy Online at Aurelia Global`,
        seoDescription: p.shortDescription,
      },
    });
    createdProducts.push(product);

    // Categories link
    await prisma.categoryRelation.upsert({
      where: {
        productId_categoryId: {
          productId: product.id,
          categoryId: categories[p.categorySlug].id,
        },
      },
      update: {},
      create: {
        productId: product.id,
        categoryId: categories[p.categorySlug].id,
        isPrimary: true,
      },
    });

    if (p.subCategorySlug && categories[p.subCategorySlug]) {
      await prisma.categoryRelation.upsert({
        where: {
          productId_categoryId: {
            productId: product.id,
            categoryId: categories[p.subCategorySlug].id,
          },
        },
        update: {},
        create: {
          productId: product.id,
          categoryId: categories[p.subCategorySlug].id,
          isPrimary: false,
        },
      });
    }

    // Images
    const existingImg = await prisma.productImage.findFirst({ where: { productId: product.id } });
    if (!existingImg) {
      await prisma.productImage.create({
        data: {
          productId: product.id,
          url: p.image,
          altText: `${p.name} studio view`,
          isPrimary: true,
          sortOrder: 0,
        },
      });
    }

    // Variants & Inventory
    for (const v of p.variants) {
      const variant = await prisma.productVariant.upsert({
        where: { sku: v.sku },
        update: {},
        create: {
          productId: product.id,
          sku: v.sku,
          title: v.title,
          attributes: v.attributes,
          price: v.price,
          mrp: v.mrp,
          imageUrl: p.image,
          isDefault: v.isDefault,
        },
      });

      const inv = await prisma.inventoryItem.findFirst({
        where: { warehouseId: blrWarehouseId, productId: product.id, variantId: variant.id },
      });
      if (!inv) {
        await prisma.inventoryItem.create({
          data: {
            warehouseId: blrWarehouseId,
            productId: product.id,
            variantId: variant.id,
            onHand: 45,
            reserved: 0,
            reorderPoint: 8,
            reorderQuantity: 30,
          },
        });
      }
    }
  }

  // Create a Product Bundle
  const bundleProduct = await prisma.product.upsert({
    where: { sku: 'AUR-BND-009' },
    update: {},
    create: {
      sku: 'AUR-BND-009',
      name: 'Executive Travel & Focus Studio Bundle',
      slug: 'executive-travel-focus-studio-bundle',
      shortDescription: 'Kinetix Reference ANC Headphones + Nomad Heritage Leather Weekender + Tech Folio.',
      description: 'Our curated global travel suite combining flagship acoustic isolation with vegetable-tanned leather carry essentials at an exclusive 18% bundle savings.',
      specifications: { Includes: '3 Flagship Items', BundleSavings: '18% Off Individual MRP', Shipping: 'Complimentary Insured Air' },
      brandId: brands['aurelia-atelier'].id,
      status: 'ACTIVE',
      productType: 'BUNDLE',
      basePrice: '31999.00',
      mrp: '50498.00',
      currencyCode: 'INR',
      warrantyText: 'Combined Global Manufacturer Warranties',
      isFeatured: true,
      badgeText: 'Bundle Save 36%',
      seoTitle: 'Executive Travel & Focus Studio Bundle | Aurelia Global',
      seoDescription: 'Save on the Kinetix ANC Headphones and Nomad Heritage Leather carry suite.',
    },
  });
  await prisma.categoryRelation.upsert({
    where: { productId_categoryId: { productId: bundleProduct.id, categoryId: categories['curated-bundles'].id } },
    update: {},
    create: { productId: bundleProduct.id, categoryId: categories['curated-bundles'].id, isPrimary: true },
  });
  const bundleImg = await prisma.productImage.findFirst({ where: { productId: bundleProduct.id } });
  if (!bundleImg) {
    await prisma.productImage.create({
      data: { productId: bundleProduct.id, url: '/images/products/bundle-executive.svg', altText: 'Executive Travel Bundle', isPrimary: true },
    });
  }
  const bundleInv = await prisma.inventoryItem.findFirst({
    where: { warehouseId: blrWarehouseId, productId: bundleProduct.id, variantId: null },
  });
  if (!bundleInv) {
    await prisma.inventoryItem.create({
      data: { warehouseId: blrWarehouseId, productId: bundleProduct.id, onHand: 20, reorderPoint: 5 },
    });
  }

  // Bundle components
  if (createdProducts.length >= 3) {
    for (const comp of [createdProducts[0], createdProducts[2], createdProducts[7]].filter(Boolean)) {
      await prisma.productBundleItem.upsert({
        where: { bundleProductId_componentId: { bundleProductId: bundleProduct.id, componentId: comp.id } },
        update: {},
        create: { bundleProductId: bundleProduct.id, componentId: comp.id, quantity: 1, discountPercent: '18.00' },
      });
    }
  }

  // Coupons (Prepaid only)
  const coupons = [
    { code: 'WELCOME10', name: '10% Off First Prepaid Order', discountType: 'PERCENTAGE', discountValue: '10.00', minOrderAmount: '1999.00', maxDiscountAmt: '3000.00', firstOrderOnly: true },
    { code: 'GLOBAL15', name: '15% Off International Orders', discountType: 'PERCENTAGE', discountValue: '15.00', minOrderAmount: '5000.00', maxDiscountAmt: '7500.00', firstOrderOnly: false },
    { code: 'PREPAID500', name: 'Flat ₹500 Prepaid Bonus', discountType: 'FIXED', discountValue: '500.00', minOrderAmount: '4999.00', firstOrderOnly: false },
  ];
  for (const c of coupons) {
    await prisma.coupon.upsert({
      where: { code: c.code },
      update: {},
      create: c,
    });
  }

  // Navigation Menus
  const navMenus = [
    {
      location: 'HEADER',
      title: 'Primary Storefront Header',
      items: [
        { label: 'All Products', url: '/products', sortOrder: 1 },
        { label: 'Audio', url: '/categories/audio-acoustics', sortOrder: 2 },
        { label: 'Timepieces', url: '/categories/timepieces', sortOrder: 3 },
        { label: 'Travel & Carry', url: '/categories/carry-travel', sortOrder: 4 },
        { label: 'Desk & Studio', url: '/categories/desk-studio', sortOrder: 5 },
        { label: 'Brands', url: '/brands', sortOrder: 6 },
        { label: 'Journal', url: '/blog', sortOrder: 7 },
      ],
    },
    {
      location: 'FOOTER_SHOP',
      title: 'Shop',
      items: [
        { label: 'All Products', url: '/products', sortOrder: 1 },
        { label: 'Featured Categories', url: '/categories', sortOrder: 2 },
        { label: 'Curated Bundles', url: '/categories/curated-bundles', sortOrder: 3 },
        { label: 'Global Brands', url: '/brands', sortOrder: 4 },
      ],
    },
    {
      location: 'FOOTER_SUPPORT',
      title: 'Customer Care',
      items: [
        { label: 'Track Order', url: '/track-order', sortOrder: 1 },
        { label: 'Customer Support', url: '/account/support', sortOrder: 2 },
        { label: 'FAQ', url: '/faq', sortOrder: 3 },
        { label: 'Contact Us', url: '/contact', sortOrder: 4 },
        { label: 'About Aurelia', url: '/about', sortOrder: 5 },
      ],
    },
    {
      location: 'FOOTER_LEGAL',
      title: 'Policies',
      items: [
        { label: 'Shipping Policy', url: '/shipping-policy', sortOrder: 1 },
        { label: 'Return Policy', url: '/return-policy', sortOrder: 2 },
        { label: 'Refund Policy', url: '/refund-policy', sortOrder: 3 },
        { label: 'Privacy Policy', url: '/privacy-policy', sortOrder: 4 },
        { label: 'Terms & Conditions', url: '/terms', sortOrder: 5 },
        { label: 'Cookie Policy', url: '/cookie-policy', sortOrder: 6 },
      ],
    },
  ];

  for (const nm of navMenus) {
    const menu = await prisma.navigationMenu.upsert({
      where: { location: nm.location },
      update: { title: nm.title },
      create: { location: nm.location, title: nm.title },
    });
    const existingItems = await prisma.navigationItem.count({ where: { menuId: menu.id } });
    if (existingItems === 0) {
      await prisma.navigationItem.createMany({
        data: nm.items.map((it) => ({ ...it, menuId: menu.id })),
      });
    }
  }

  // Homepage with Visual Builder sections
  const homePage = await prisma.page.upsert({
    where: { slug: 'home' },
    update: {},
    create: {
      slug: 'home',
      title: 'Homepage',
      pageType: 'HOME',
      isPublished: true,
    },
  });

  const existingSections = await prisma.pageSection.count({ where: { pageId: homePage.id } });
  if (existingSections === 0) {
    const defaultSections = [
      {
        type: 'announcement_bar',
        title: '100% Prepaid Insured Global Delivery • Free Express Air Shipping across India above ₹2,999',
        subtitle: 'Use code WELCOME10 for 10% off your first prepaid order',
        sortOrder: 0,
        backgroundColor: '#0f172a',
        textColor: '#f8fafc',
        settings: { ctaLabel: 'Shop New Arrivals', ctaUrl: '/products?sort=newest' },
      },
      {
        type: 'hero_slider',
        title: 'Engineered for Permanence. Delivered Worldwide.',
        subtitle: 'Precision studio acoustics, sapphire timepieces, and vegetable-tanned travel goods — sold directly by Aurelia Global with verified prepaid checkout.',
        sortOrder: 1,
        backgroundColor: '#f5f5f4',
        textColor: '#0f172a',
        settings: {
          slides: [
            {
              badge: 'Flagship Collection 2026',
              headline: 'Precision Craftsmanship for Modern Living',
              subheadline: 'Direct-from-atelier hardware and travel carry goods with 100% insured prepaid delivery across India and 40+ international destinations.',
              ctaLabel: 'Explore Collection',
              ctaUrl: '/products',
              secondaryLabel: 'Shop Bundles',
              secondaryUrl: '/categories/curated-bundles',
              imageUrl: '/images/products/headphones-obsidian.svg',
            },
            {
              badge: 'Horology Series',
              headline: 'Chronos Meridian Sapphire 40mm',
              subheadline: 'High-beat automatic movement housed in brushed 316L surgical steel.',
              ctaLabel: 'Discover Timepieces',
              ctaUrl: '/categories/timepieces',
              imageUrl: '/images/products/watch-meridian.svg',
            },
          ],
        },
      },
      {
        type: 'featured_categories',
        title: 'Shop by Department',
        subtitle: 'Curated hardware, horology, and travel carry built for daily mastery.',
        sortOrder: 2,
        backgroundColor: '#ffffff',
        textColor: '#0f172a',
        settings: { limit: 6 },
      },
      {
        type: 'product_collection',
        title: 'Featured Essentials',
        subtitle: 'Flagship releases verified by our quality engineering lab.',
        sortOrder: 3,
        backgroundColor: '#fafaf9',
        textColor: '#0f172a',
        settings: { filter: 'featured', limit: 4 },
      },
      {
        type: 'flash_sale',
        title: 'Seasonal Atelier Showcase',
        subtitle: 'Limited-run collector pieces with instant prepaid checkout savings.',
        sortOrder: 4,
        backgroundColor: '#1e293b',
        textColor: '#ffffff',
        settings: { badge: 'Prepaid Exclusive', endsInHours: 48, couponCode: 'PREPAID500' },
      },
      {
        type: 'product_collection',
        title: 'Best Sellers',
        subtitle: 'Most ordered across India, US, UK, UAE & Singapore.',
        sortOrder: 5,
        backgroundColor: '#ffffff',
        textColor: '#0f172a',
        settings: { filter: 'best_sellers', limit: 4 },
      },
      {
        type: 'product_bundles',
        title: 'Curated Bundles & Suites',
        subtitle: 'Designed together, priced better together.',
        sortOrder: 6,
        backgroundColor: '#fafaf9',
        textColor: '#0f172a',
        settings: { limit: 3 },
      },
      {
        type: 'popular_brands',
        title: 'Our House & Partner Brands',
        subtitle: 'Authentic, single-seller warranty-backed provenance on every order.',
        sortOrder: 7,
        backgroundColor: '#ffffff',
        textColor: '#0f172a',
        settings: { limit: 5 },
      },
      {
        type: 'trust_badges',
        title: 'Why Discerning Customers Choose Aurelia Global',
        subtitle: 'Transparent pricing, encrypted prepaid checkout, and insured global logistics.',
        sortOrder: 8,
        backgroundColor: '#f8fafc',
        textColor: '#0f172a',
        settings: {
          items: [
            { title: '100% Prepaid Security', desc: 'Encrypted UPI, Cards, NetBanking, Apple Pay, Google Pay & PayPal. Zero unverified orders.' },
            { title: 'Direct Single-Seller Provenance', desc: 'Every item ships directly from Aurelia fulfillment hubs with authentic serial verification.' },
            { title: 'Insured Global Air Shipping', desc: 'Real-time tracking via Shiprocket, DHL Express & FedEx to India and international destinations.' },
            { title: '14-Day Hassle-Free Returns', desc: 'Self-serve return & refund tracking directly from your customer dashboard.' },
          ],
        },
      },
      {
        type: 'blog_highlights',
        title: 'From the Aurelia Journal',
        subtitle: 'Engineering notes, material guides, and travel essays.',
        sortOrder: 9,
        backgroundColor: '#ffffff',
        textColor: '#0f172a',
        settings: { limit: 3 },
      },
      {
        type: 'newsletter',
        title: 'Join the Global Dispatch',
        subtitle: 'Receive early access to numbered editions, engineering journals, and prepaid member offers.',
        sortOrder: 10,
        backgroundColor: '#0f172a',
        textColor: '#f8fafc',
        settings: { buttonText: 'Subscribe' },
      },
    ];

    await prisma.pageSection.createMany({
      data: defaultSections.map((s) => ({
        pageId: homePage.id,
        type: s.type,
        title: s.title,
        subtitle: s.subtitle,
        sortOrder: s.sortOrder,
        backgroundColor: s.backgroundColor,
        textColor: s.textColor,
        settings: s.settings,
      })),
    });

    await prisma.pageVersion.create({
      data: {
        pageId: homePage.id,
        versionNum: 1,
        status: 'PUBLISHED',
        publishedAt: new Date(),
        sections: defaultSections,
      },
    });
  }

  // Blog Categories & Articles
  const journalCat = await prisma.blogCategory.upsert({
    where: { slug: 'engineering-design' },
    update: {},
    create: { name: 'Engineering & Design', slug: 'engineering-design', description: 'Behind the materials and acoustic architecture.' },
  });
  const travelCat = await prisma.blogCategory.upsert({
    where: { slug: 'global-travel' },
    update: {},
    create: { name: 'Global Travel', slug: 'global-travel', description: 'Packing light and crossing borders smoothly.' },
  });

  const posts = [
    {
      slug: 'inside-beryllium-acoustic-drivers',
      categoryId: journalCat.id,
      title: 'Why Beryllium Acoustic Drivers Transform Studio Reference Listening',
      excerpt: 'Exploring stiffness-to-weight ratios, transient speed, and distortion control inside modern ANC headphones.',
      content: 'Acoustic diaphragm stiffness determines how faithfully a driver reproduces rapid musical transients without breakup resonance. In the Kinetix Reference ANC, a 40mm beryllium-coated dome achieves exceptional rigidity at minimal mass, yielding crisp spatial imaging even with active noise cancellation engaged.',
      coverImageUrl: '/images/products/headphones-obsidian.svg',
      authorName: 'Dr. Rohan Kulkarni, Acoustic Lead',
      publishedAt: new Date('2026-10-12T10:00:00Z'),
    },
    {
      slug: 'vegetable-tanned-leather-aging-guide',
      categoryId: travelCat.id,
      title: 'Patina Over Time: Caring for Full-Grain Vegetable-Tanned Leather',
      excerpt: 'How natural tannins age gracefully across international climates and how to condition your weekender bag.',
      content: 'Unlike chrome-tanned split hides coated in synthetic sealants, full-grain vegetable-tanned buffalo hide retains its natural pore structure. Over months of cabin flights and rail journeys, exposure to sunlight and hand oils develops a rich amber patina unique to its owner.',
      coverImageUrl: '/images/products/weekender-leather.svg',
      authorName: 'Meera Nair, Atelier Director',
      publishedAt: new Date('2026-11-04T10:00:00Z'),
    },
  ];
  for (const post of posts) {
    await prisma.blogPost.upsert({
      where: { slug: post.slug },
      update: {},
      create: post,
    });
  }

  // Policy & Informational CMS pages
  const policyPages = [
    { slug: 'about', title: 'About Aurelia Global', pageType: 'CUSTOM' },
    { slug: 'privacy-policy', title: 'Privacy Policy', pageType: 'POLICY' },
    { slug: 'terms', title: 'Terms & Conditions', pageType: 'POLICY' },
    { slug: 'shipping-policy', title: 'Shipping & Customs Policy', pageType: 'POLICY' },
    { slug: 'return-policy', title: 'Return & Replacement Policy', pageType: 'POLICY' },
    { slug: 'refund-policy', title: 'Prepaid Refund Policy', pageType: 'POLICY' },
    { slug: 'cookie-policy', title: 'Cookie & Consent Policy', pageType: 'POLICY' },
    { slug: 'faq', title: 'Frequently Asked Questions', pageType: 'POLICY' },
  ];
  for (const pp of policyPages) {
    await prisma.page.upsert({
      where: { slug: pp.slug },
      update: {},
      create: { ...pp, isPublished: true },
    });
  }

  // Dev/Staging sample customer account (for testing login & checkout flows)
  const sampleCustomer = await prisma.user.upsert({
    where: { email: 'customer@example.com' },
    update: {},
    create: {
      email: 'customer@example.com',
      phone: '+919876543210',
      passwordHash: await hashArgon2id('Customer@2026!'),
      emailVerifiedAt: new Date(),
      phoneVerifiedAt: new Date(),
      preferredCurrency: 'INR',
      preferredCountry: 'IN',
      profile: {
        create: {
          firstName: 'Aarav',
          lastName: 'Sharma',
          displayName: 'Aarav S.',
        },
      },
      loyaltyAccount: {
        create: {
          pointsBalance: 250,
          lifetimePoints: 250,
          tier: 'SILVER',
        },
      },
    },
  });

  const existingAddr = await prisma.userAddress.findFirst({ where: { userId: sampleCustomer.id } });
  if (!existingAddr) {
    await prisma.userAddress.create({
      data: {
        userId: sampleCustomer.id,
        label: 'Home',
        fullName: 'Aarav Sharma',
        phone: '+919876543210',
        addressLine1: '104 Residency Heights, Lavelle Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560001',
        countryCode: 'IN',
        isDefault: true,
      },
    });
  }
}

async function main() {
  const { blrWarehouse } = await seedCoreInfrastructure();

  const allowSample =
    process.env.ALLOW_SAMPLE_SEED === 'true' && process.env.NODE_ENV !== 'production';

  if (allowSample) {
    await seedSampleCatalogAndStorefront(blrWarehouse.id);
  } else {
    console.log('Skipping sample catalog seed (production mode or ALLOW_SAMPLE_SEED != true).');
  }

  console.log('Database seeding completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
