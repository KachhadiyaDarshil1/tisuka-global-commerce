import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../common/redis.service';

@Injectable()
export class GlobalCommerceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async getCommerceContext(countryCode = 'IN', currencyCode?: string, stateCode?: string) {
    const cleanCountry = countryCode.toUpperCase();
    const cleanState = stateCode?.trim().toUpperCase() || '';
    const cacheKey = `ctx:${cleanCountry}:${currencyCode || 'default'}:${cleanState || 'ALL'}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) return JSON.parse(cached);

    const [countries, currencies, languages, rates] = await Promise.all([
      this.prisma.country.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      this.prisma.currency.findMany({ where: { isActive: true } }),
      this.prisma.language.findMany({ where: { isActive: true } }),
      this.prisma.currencyRate.findMany({ where: { fromCode: 'INR' } }),
    ]);

    const activeCountry =
      countries.find((c) => c.code === cleanCountry) ||
      countries.find((c) => c.code === 'IN') ||
      countries[0];

    const targetCurrencyCode =
      currencyCode?.toUpperCase() || activeCountry?.defaultCurrency || 'INR';
    const activeCurrency =
      currencies.find((c) => c.code === targetCurrencyCode) ||
      currencies.find((c) => c.code === 'INR') ||
      currencies[0];

    const rateRow = rates.find((r) => r.toCode === activeCurrency?.code);
    const exchangeRate = rateRow ? Number(rateRow.rate) : 1;

    const taxBreakdown = await this.calculateZoneTaxBreakdown(
      activeCountry?.code || 'IN',
      cleanState,
      100,
    );
    const taxRatePct = taxBreakdown.taxRatePct;

    const matchedPriceLists = await this.findMatchingPriceLists(
      activeCountry?.code || cleanCountry,
      activeCurrency?.code || targetCurrencyCode,
    );
    const activePriceList = matchedPriceLists[0] || null;
    const taxMode =
      activePriceList?.taxMode === 'TAX_INCLUSIVE'
        ? 'TAX_INCLUSIVE'
        : 'TAX_EXCLUSIVE';

    const result = {
      activeCountry,
      activeCurrency,
      exchangeRate,
      taxRatePct,
      taxMode,
      activePriceList: activePriceList
        ? {
            id: activePriceList.id,
            name: activePriceList.name,
            currencyCode: activePriceList.currencyCode,
            countryCode: activePriceList.countryCode,
            regionCode: activePriceList.regionCode,
            taxMode: activePriceList.taxMode,
            priority: activePriceList.priority,
          }
        : null,
      countries,
      currencies,
      languages,
      rates: rates.map((r) => ({ from: r.fromCode, to: r.toCode, rate: Number(r.rate) })),
    };

    await this.redis.set(cacheKey, JSON.stringify(result), 120);
    return result;
  }

  async convertFromInr(amountInr: number, targetCurrency: string): Promise<{ amount: number; rate: number }> {
    const code = targetCurrency.toUpperCase();
    if (code === 'INR') return { amount: Number(amountInr.toFixed(2)), rate: 1 };

    const rateRow = await this.prisma.currencyRate.findUnique({
      where: { fromCode_toCode: { fromCode: 'INR', toCode: code } },
    });
    const rate = rateRow ? Number(rateRow.rate) : 1;
    const converted = code === 'JPY' ? Math.round(amountInr * rate) : Number((amountInr * rate).toFixed(2));
    return { amount: converted, rate };
  }

  async adminGetAll() {
    const [
      countries,
      currencies,
      rates,
      languages,
      taxZones,
      priceLists,
      productPrices,
      products,
      taxAuditLogs,
      priceHistory,
    ] = await Promise.all([
      this.prisma.country.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.currency.findMany(),
      this.prisma.currencyRate.findMany(),
      this.prisma.language.findMany(),
      this.prisma.taxZone.findMany({
        include: {
          rules: {
            orderBy: { priority: 'asc' },
            include: { rates: { orderBy: { createdAt: 'asc' } } },
          },
        },
        orderBy: [{ countryCode: 'asc' }, { stateCode: 'asc' }],
      }),
      this.prisma.priceList.findMany({
        orderBy: [{ priority: 'desc' }, { name: 'asc' }],
        include: { _count: { select: { prices: true } } },
      }),
      this.prisma.productPrice.findMany({
        orderBy: { updatedAt: 'desc' },
        take: 200,
        include: {
          priceList: {
            select: {
              id: true,
              name: true,
              currencyCode: true,
              countryCode: true,
              regionCode: true,
              taxMode: true,
              priority: true,
            },
          },
          product: { select: { id: true, name: true, sku: true, basePrice: true, mrp: true } },
          variant: { select: { id: true, sku: true, title: true, price: true, mrp: true } },
        },
      }),
      this.prisma.product.findMany({
        where: { status: { not: 'ARCHIVED' } },
        orderBy: { name: 'asc' },
        take: 200,
        select: {
          id: true,
          name: true,
          sku: true,
          basePrice: true,
          mrp: true,
          variants: { select: { id: true, sku: true, title: true, price: true, mrp: true } },
        },
      }),
      this.prisma.auditLog.findMany({
        where: { resource: 'tax_zones' },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.auditLog.findMany({
        where: { resource: 'regional_pricing' },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    ]);
    return {
      countries,
      currencies,
      rates,
      languages,
      taxZones,
      priceLists,
      productPrices,
      products,
      taxAuditLogs,
      priceHistory,
    };
  }

  async upsertCountry(data: {
    code: string;
    name: string;
    defaultCurrency: string;
    defaultLanguage?: string;
    isActive?: boolean;
    shippingAvailable?: boolean;
    estimatedDutyRate?: number;
  }) {
    const code = data.code.toUpperCase();
    const res = await this.prisma.country.upsert({
      where: { code },
      update: {
        name: data.name,
        defaultCurrency: data.defaultCurrency,
        defaultLanguage: data.defaultLanguage || 'en',
        isActive: data.isActive ?? true,
        shippingAvailable: data.shippingAvailable ?? true,
        estimatedDutyRate: data.estimatedDutyRate ?? 0,
      },
      create: {
        code,
        name: data.name,
        defaultCurrency: data.defaultCurrency,
        defaultLanguage: data.defaultLanguage || 'en',
        isActive: data.isActive ?? true,
        shippingAvailable: data.shippingAvailable ?? true,
        estimatedDutyRate: data.estimatedDutyRate ?? 0,
      },
    });
    await this.redis.delByPrefix('ctx:');
    return res;
  }

  async updateCurrencyRate(fromCode: string, toCode: string, rate: number) {
    const res = await this.prisma.currencyRate.upsert({
      where: { fromCode_toCode: { fromCode: fromCode.toUpperCase(), toCode: toCode.toUpperCase() } },
      update: { rate, effectiveAt: new Date() },
      create: { fromCode: fromCode.toUpperCase(), toCode: toCode.toUpperCase(), rate },
    });
    await this.redis.delByPrefix('ctx:');
    return res;
  }

  async updateTaxRate(
    taxZoneId: string,
    payload: {
      rate: number;
      name: string;
      zoneName?: string;
      countryCode?: string;
      stateCode?: string | null;
      isActive?: boolean;
      taxClass?: string;
    },
    actor?: { adminUserId?: string; email?: string },
  ) {
    const rateNum = Number(payload.rate);
    const rateLabel = (payload.name || '').trim();
    if (!Number.isFinite(rateNum) || rateNum < 0 || rateNum > 100) {
      throw new BadRequestException('Tax rate percentage must be between 0 and 100');
    }
    if (!rateLabel) {
      throw new BadRequestException('Tax rate label is required');
    }
    const cleanCountry =
      payload.countryCode !== undefined ? payload.countryCode.trim().toUpperCase() : undefined;
    if (cleanCountry !== undefined && !/^[A-Z]{2}$/.test(cleanCountry)) {
      throw new BadRequestException('Country code must be a 2-letter ISO code');
    }

    const zone = await this.prisma.taxZone.findUnique({
      where: { id: taxZoneId },
      include: { rules: { include: { rates: true } } },
    });
    if (!zone) throw new NotFoundException('Tax zone not found');

    const beforeFirstRule = zone.rules?.[0];
    const beforeFirstRate = beforeFirstRule?.rates?.[0];
    const beforeData = {
      name: zone.name,
      countryCode: zone.countryCode,
      stateCode: zone.stateCode,
      isActive: zone.isActive,
      taxClass: beforeFirstRule?.taxClass ?? 'STANDARD',
      rateName: beforeFirstRate?.name ?? null,
      rate: beforeFirstRate ? Number(beforeFirstRate.rate) : null,
    };

    await this.prisma.$transaction(async (tx) => {
      await tx.taxZone.update({
        where: { id: taxZoneId },
        data: {
          ...(payload.zoneName?.trim() ? { name: payload.zoneName.trim() } : {}),
          ...(cleanCountry ? { countryCode: cleanCountry } : {}),
          ...(payload.stateCode !== undefined
            ? { stateCode: payload.stateCode ? payload.stateCode.trim().toUpperCase() : null }
            : {}),
          ...(payload.isActive !== undefined ? { isActive: Boolean(payload.isActive) } : {}),
        },
      });

      let ruleId = beforeFirstRule?.id;
      if (ruleId) {
        if (payload.taxClass?.trim()) {
          await tx.taxRule.update({
            where: { id: ruleId },
            data: { taxClass: payload.taxClass.trim().toUpperCase() },
          });
        }
      } else {
        const createdRule = await tx.taxRule.create({
          data: {
            taxZoneId: zone.id,
            taxClass: payload.taxClass?.trim().toUpperCase() || 'STANDARD',
          },
        });
        ruleId = createdRule.id;
      }

      if (beforeFirstRate) {
        await tx.taxRate.update({
          where: { id: beforeFirstRate.id },
          data: { rate: rateNum, name: rateLabel },
        });
      } else {
        await tx.taxRate.create({
          data: { taxRuleId: ruleId, rate: rateNum, name: rateLabel },
        });
      }
    });

    await this.redis.delByPrefix('ctx:');
    const updated = await this.prisma.taxZone.findUnique({
      where: { id: taxZoneId },
      include: { rules: { include: { rates: true } } },
    });

    const updatedRule = updated?.rules?.[0];
    const updatedRate = updatedRule?.rates?.[0];
    await this.prisma.auditLog.create({
      data: {
        adminUserId: actor?.adminUserId,
        actorEmail: actor?.email,
        action: 'TAX_ZONE_UPDATED',
        resource: 'tax_zones',
        resourceId: taxZoneId,
        beforeData,
        afterData: {
          name: updated?.name,
          countryCode: updated?.countryCode,
          stateCode: updated?.stateCode,
          isActive: updated?.isActive,
          taxClass: updatedRule?.taxClass ?? 'STANDARD',
          rateName: updatedRate?.name ?? rateLabel,
          rate: updatedRate ? Number(updatedRate.rate) : rateNum,
        },
      },
    });

    return updated;
  }

  async calculateZoneTaxBreakdown(
    countryCode = 'IN',
    stateCode?: string,
    amount = 100,
  ) {
    const cleanCountry = (countryCode || 'IN').trim().toUpperCase();
    const cleanState = stateCode?.trim().toUpperCase() || '';
    const countryZones = await this.prisma.taxZone.findMany({
      where: { countryCode: cleanCountry },
      orderBy: { createdAt: 'asc' },
      include: {
        rules: {
          orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
          include: { rates: { orderBy: { createdAt: 'asc' } } },
        },
      },
    });

    const activeZones = countryZones.filter((z) => z.isActive);
    const stateZones = cleanState
      ? activeZones.filter((z) => z.stateCode?.toUpperCase() === cleanState)
      : [];
    const countryWideZones = activeZones.filter((z) => !z.stateCode);
    const matchedZones = stateZones.length > 0 ? stateZones : countryWideZones;
    const countryFallbackUsed = stateZones.length === 0 && countryWideZones.length > 0;

    let taxRatePct = 0;
    let simplePct = 0;
    let compoundMultiplier = 1;
    const appliedRates: Array<{
      zoneName: string;
      taxClass: string;
      priority: number;
      rateName: string;
      rate: number;
      isCompound: boolean;
    }> = [];

    if (countryZones.length === 0) {
      taxRatePct = 18;
      simplePct = 18;
    } else if (matchedZones.length > 0) {
      const sortedRules = matchedZones
        .flatMap((z) =>
          (z.rules || []).map((rule) => ({ zoneName: z.name, rule })),
        )
        .sort((a, b) => a.rule.priority - b.rule.priority);

      for (const entry of sortedRules) {
        for (const r of entry.rule.rates || []) {
          const val = Number(r.rate);
          appliedRates.push({
            zoneName: entry.zoneName,
            taxClass: entry.rule.taxClass,
            priority: entry.rule.priority,
            rateName: r.name,
            rate: val,
            isCompound: Boolean(r.isCompound),
          });
          if (r.isCompound) {
            compoundMultiplier *= 1 + val / 100;
          } else {
            simplePct += val;
          }
        }
      }
      taxRatePct = Number(
        (((1 + simplePct / 100) * compoundMultiplier - 1) * 100).toFixed(3),
      );
    }

    const baseAmount = Number.isFinite(Number(amount)) ? Math.max(0, Number(amount)) : 100;
    return {
      countryCode: cleanCountry,
      stateCode: cleanState || null,
      matchedZoneIds: matchedZones.map((z) => z.id),
      matchedZoneNames: matchedZones.map((z) => z.name),
      countryFallbackUsed,
      disabledAllZones: countryZones.length > 0 && matchedZones.length === 0,
      usedDefaultFallback: countryZones.length === 0,
      taxRatePct,
      simplePct: Number(simplePct.toFixed(3)),
      compoundFactor: Number(compoundMultiplier.toFixed(6)),
      estimatedTaxAmount: Number(((baseAmount * taxRatePct) / 100).toFixed(2)),
      appliedRates,
    };
  }

  async createTaxZone(
    payload: {
      name: string;
      countryCode: string;
      stateCode?: string | null;
      isActive?: boolean;
      taxClass?: string;
      rateName?: string;
      rate?: number;
      isCompound?: boolean;
    },
    actor?: { adminUserId?: string; email?: string },
  ) {
    const cleanCountry = payload.countryCode?.trim().toUpperCase();
    if (!payload.name?.trim() || !cleanCountry || !/^[A-Z]{2}$/.test(cleanCountry)) {
      throw new BadRequestException('Zone name and 2-letter ISO country code are required');
    }
    const cleanState = payload.stateCode?.trim() ? payload.stateCode.trim().toUpperCase() : null;
    const rateVal = payload.rate !== undefined ? Number(payload.rate) : null;
    if (rateVal !== null && (!Number.isFinite(rateVal) || rateVal < 0 || rateVal > 100)) {
      throw new BadRequestException('Tax rate percentage must be between 0 and 100');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const zone = await tx.taxZone.create({
        data: {
          name: payload.name.trim(),
          countryCode: cleanCountry,
          stateCode: cleanState,
          isActive: payload.isActive !== undefined ? Boolean(payload.isActive) : true,
        },
      });
      if (rateVal !== null || payload.rateName?.trim()) {
        const rule = await tx.taxRule.create({
          data: {
            taxZoneId: zone.id,
            taxClass: payload.taxClass?.trim().toUpperCase() || 'STANDARD',
            priority: 1,
          },
        });
        await tx.taxRate.create({
          data: {
            taxRuleId: rule.id,
            name: payload.rateName?.trim() || 'Standard Tax',
            rate: rateVal ?? 0,
            isCompound: Boolean(payload.isCompound),
          },
        });
      }
      return tx.taxZone.findUnique({
        where: { id: zone.id },
        include: { rules: { include: { rates: true } } },
      });
    });

    await this.redis.delByPrefix('ctx:');
    await this.prisma.auditLog.create({
      data: {
        adminUserId: actor?.adminUserId,
        actorEmail: actor?.email,
        action: 'TAX_ZONE_CREATED',
        resource: 'tax_zones',
        resourceId: created?.id || '',
        afterData: { name: created?.name, countryCode: cleanCountry, stateCode: cleanState, rate: rateVal },
      },
    });
    return created;
  }

  async deleteTaxZone(zoneId: string, actor?: { adminUserId?: string; email?: string }) {
    const zone = await this.prisma.taxZone.findUnique({ where: { id: zoneId } });
    if (!zone) throw new NotFoundException('Tax zone not found');
    await this.prisma.taxZone.delete({ where: { id: zoneId } });
    await this.redis.delByPrefix('ctx:');
    await this.prisma.auditLog.create({
      data: {
        adminUserId: actor?.adminUserId,
        actorEmail: actor?.email,
        action: 'TAX_ZONE_DELETED',
        resource: 'tax_zones',
        resourceId: zoneId,
        beforeData: { name: zone.name, countryCode: zone.countryCode, stateCode: zone.stateCode },
      },
    });
    return { deleted: true };
  }

  async createTaxRule(
    taxZoneId: string,
    body: { taxClass?: string; priority?: number },
    actor?: { adminUserId?: string; email?: string },
  ) {
    const zone = await this.prisma.taxZone.findUnique({ where: { id: taxZoneId } });
    if (!zone) throw new NotFoundException('Tax zone not found');
    const rule = await this.prisma.taxRule.create({
      data: {
        taxZoneId,
        taxClass: body.taxClass?.trim().toUpperCase() || 'STANDARD',
        priority: Number.isFinite(Number(body.priority)) ? Number(body.priority) : 0,
      },
      include: { rates: true },
    });
    await this.redis.delByPrefix('ctx:');
    await this.prisma.auditLog.create({
      data: {
        adminUserId: actor?.adminUserId,
        actorEmail: actor?.email,
        action: 'TAX_RULE_CREATED',
        resource: 'tax_zones',
        resourceId: taxZoneId,
        afterData: { name: zone.name, ruleId: rule.id, taxClass: rule.taxClass, priority: rule.priority },
      },
    });
    return rule;
  }

  async updateTaxRule(
    ruleId: string,
    body: { taxClass?: string; priority?: number },
    actor?: { adminUserId?: string; email?: string },
  ) {
    const rule = await this.prisma.taxRule.findUnique({ where: { id: ruleId } });
    if (!rule) throw new NotFoundException('Tax rule not found');
    const updated = await this.prisma.taxRule.update({
      where: { id: ruleId },
      data: {
        ...(body.taxClass?.trim() ? { taxClass: body.taxClass.trim().toUpperCase() } : {}),
        ...(body.priority !== undefined ? { priority: Number(body.priority) } : {}),
      },
      include: { rates: true },
    });
    await this.redis.delByPrefix('ctx:');
    await this.prisma.auditLog.create({
      data: {
        adminUserId: actor?.adminUserId,
        actorEmail: actor?.email,
        action: 'TAX_RULE_UPDATED',
        resource: 'tax_zones',
        resourceId: rule.taxZoneId,
        beforeData: { ruleId, taxClass: rule.taxClass, priority: rule.priority },
        afterData: { ruleId, taxClass: updated.taxClass, priority: updated.priority },
      },
    });
    return updated;
  }

  async deleteTaxRule(ruleId: string, actor?: { adminUserId?: string; email?: string }) {
    const rule = await this.prisma.taxRule.findUnique({ where: { id: ruleId } });
    if (!rule) throw new NotFoundException('Tax rule not found');
    await this.prisma.taxRule.delete({ where: { id: ruleId } });
    await this.redis.delByPrefix('ctx:');
    await this.prisma.auditLog.create({
      data: {
        adminUserId: actor?.adminUserId,
        actorEmail: actor?.email,
        action: 'TAX_RULE_DELETED',
        resource: 'tax_zones',
        resourceId: rule.taxZoneId,
        beforeData: { ruleId, taxClass: rule.taxClass },
      },
    });
    return { deleted: true };
  }

  async createTaxRate(
    taxRuleId: string,
    body: { name: string; rate: number; isCompound?: boolean },
    actor?: { adminUserId?: string; email?: string },
  ) {
    const rule = await this.prisma.taxRule.findUnique({ where: { id: taxRuleId } });
    if (!rule) throw new NotFoundException('Tax rule not found');
    const rateNum = Number(body.rate);
    if (!body.name?.trim() || !Number.isFinite(rateNum) || rateNum < 0 || rateNum > 100) {
      throw new BadRequestException('Rate label and percentage (0–100) are required');
    }
    const rateRow = await this.prisma.taxRate.create({
      data: {
        taxRuleId,
        name: body.name.trim(),
        rate: rateNum,
        isCompound: Boolean(body.isCompound),
      },
    });
    await this.redis.delByPrefix('ctx:');
    await this.prisma.auditLog.create({
      data: {
        adminUserId: actor?.adminUserId,
        actorEmail: actor?.email,
        action: 'TAX_RATE_CREATED',
        resource: 'tax_zones',
        resourceId: rule.taxZoneId,
        afterData: { ruleId: taxRuleId, name: rateRow.name, rate: rateNum, isCompound: rateRow.isCompound },
      },
    });
    return rateRow;
  }

  async updateTaxRateItem(
    rateId: string,
    body: { name?: string; rate?: number; isCompound?: boolean },
    actor?: { adminUserId?: string; email?: string },
  ) {
    const rateRow = await this.prisma.taxRate.findUnique({
      where: { id: rateId },
      include: { taxRule: true },
    });
    if (!rateRow) throw new NotFoundException('Tax rate not found');
    const nextRate = body.rate !== undefined ? Number(body.rate) : Number(rateRow.rate);
    if (!Number.isFinite(nextRate) || nextRate < 0 || nextRate > 100) {
      throw new BadRequestException('Rate percentage must be between 0 and 100');
    }
    const updated = await this.prisma.taxRate.update({
      where: { id: rateId },
      data: {
        ...(body.name?.trim() ? { name: body.name.trim() } : {}),
        rate: nextRate,
        ...(body.isCompound !== undefined ? { isCompound: Boolean(body.isCompound) } : {}),
      },
    });
    await this.redis.delByPrefix('ctx:');
    await this.prisma.auditLog.create({
      data: {
        adminUserId: actor?.adminUserId,
        actorEmail: actor?.email,
        action: 'TAX_RATE_UPDATED',
        resource: 'tax_zones',
        resourceId: rateRow.taxRule.taxZoneId,
        beforeData: { rateId, name: rateRow.name, rate: Number(rateRow.rate), isCompound: rateRow.isCompound },
        afterData: { rateId, name: updated.name, rate: Number(updated.rate), isCompound: updated.isCompound },
      },
    });
    return updated;
  }

  async deleteTaxRate(rateId: string, actor?: { adminUserId?: string; email?: string }) {
    const rateRow = await this.prisma.taxRate.findUnique({
      where: { id: rateId },
      include: { taxRule: true },
    });
    if (!rateRow) throw new NotFoundException('Tax rate not found');
    await this.prisma.taxRate.delete({ where: { id: rateId } });
    await this.redis.delByPrefix('ctx:');
    await this.prisma.auditLog.create({
      data: {
        adminUserId: actor?.adminUserId,
        actorEmail: actor?.email,
        action: 'TAX_RATE_DELETED',
        resource: 'tax_zones',
        resourceId: rateRow.taxRule.taxZoneId,
        beforeData: { rateId, name: rateRow.name, rate: Number(rateRow.rate) },
      },
    });
    return { deleted: true };
  }

  async listTranslations() {
    return this.prisma.translation.findMany({
      orderBy: [{ languageCode: 'asc' }, { key: 'asc' }],
    });
  }

  async upsertTranslation(body: {
    languageCode: string;
    namespace?: string;
    key: string;
    value: string;
  }) {
    const ns = body.namespace || 'common';
    return this.prisma.translation.upsert({
      where: {
        languageCode_namespace_key: {
          languageCode: body.languageCode,
          namespace: ns,
          key: body.key,
        },
      },
      update: { value: body.value },
      create: {
        languageCode: body.languageCode,
        namespace: ns,
        key: body.key,
        value: body.value,
      },
    });
  }

  private getRegionsForCountry(countryCode: string): string[] {
    const cc = countryCode.toUpperCase();
    const map: Record<string, string[]> = {
      US: ['NA', 'AMERICAS'],
      CA: ['NA', 'AMERICAS'],
      MX: ['NA', 'AMERICAS', 'LATAM'],
      GB: ['EU', 'EMEA', 'UK'],
      DE: ['EU', 'EMEA'],
      FR: ['EU', 'EMEA'],
      IT: ['EU', 'EMEA'],
      ES: ['EU', 'EMEA'],
      NL: ['EU', 'EMEA'],
      SE: ['EU', 'EMEA'],
      AE: ['MIDDLE_EAST', 'GCC', 'EMEA'],
      SA: ['MIDDLE_EAST', 'GCC', 'EMEA'],
      IN: ['APAC', 'SOUTH_ASIA'],
      SG: ['APAC', 'SEA'],
      JP: ['APAC'],
      AU: ['APAC', 'OCEANIA'],
    };
    return map[cc] || ['GLOBAL'];
  }

  async findMatchingPriceLists(countryCode: string, currencyCode: string, now = new Date()) {
    const cleanCountry = countryCode.toUpperCase();
    const cleanCurrency = currencyCode.toUpperCase();
    const regions = this.getRegionsForCountry(cleanCountry);

    const lists = await this.prisma.priceList.findMany({
      where: {
        currencyCode: cleanCurrency,
        isActive: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
        ],
      },
    });

    const scored = lists
      .map((pl) => {
        const plCountry = pl.countryCode?.toUpperCase() || null;
        const plRegion = pl.regionCode?.toUpperCase() || null;
        let specificity = -1;
        if (plCountry && plCountry === cleanCountry) {
          specificity = 300;
        } else if (!plCountry && plRegion && regions.includes(plRegion)) {
          specificity = 200;
        } else if (!plCountry && !plRegion) {
          specificity = pl.isDefault ? 100 : 50;
        }
        return { pl, specificity };
      })
      .filter((x) => x.specificity >= 0)
      .sort((a, b) => {
        if (b.specificity !== a.specificity) return b.specificity - a.specificity;
        if (b.pl.priority !== a.pl.priority) return b.pl.priority - a.pl.priority;
        return Number(b.pl.isDefault) - Number(a.pl.isDefault);
      });

    return scored.map((s) => s.pl);
  }

  /**
   * Resolves deterministic regional product/variant prices:
   * 1) Active Variant regional override in highest-precedence matching PriceList (country > region > currency default, then priority)
   * 2) Active Product regional override in highest-precedence matching PriceList
   * 3) Base INR price converted via active CurrencyRate
   */
  async createRegionalPriceResolver(params: {
    productIds: string[];
    countryCode: string;
    currencyCode: string;
    exchangeRate: number;
    now?: Date;
  }) {
    const now = params.now || new Date();
    const matchedLists = await this.findMatchingPriceLists(
      params.countryCode,
      params.currencyCode,
      now,
    );
    const defaultList = matchedLists[0] || null;
    const defaultTaxMode: 'TAX_INCLUSIVE' | 'TAX_EXCLUSIVE' =
      defaultList?.taxMode === 'TAX_INCLUSIVE' ? 'TAX_INCLUSIVE' : 'TAX_EXCLUSIVE';

    const listOrder = new Map<string, number>();
    const listMap = new Map<string, (typeof matchedLists)[number]>();
    matchedLists.forEach((pl, idx) => {
      listOrder.set(pl.id, idx);
      listMap.set(pl.id, pl);
    });

    const rows =
      matchedLists.length > 0 && params.productIds.length > 0
        ? await this.prisma.productPrice.findMany({
            where: {
              priceListId: { in: matchedLists.map((l) => l.id) },
              productId: { in: params.productIds },
              AND: [
                { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
                { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
              ],
            },
          })
        : [];

    rows.sort((a, b) => {
      const idxA = listOrder.get(a.priceListId) ?? 9999;
      const idxB = listOrder.get(b.priceListId) ?? 9999;
      return idxA - idxB;
    });

    return {
      defaultTaxMode,
      activePriceList: defaultList,
      resolve: (opts: {
        productId: string;
        variantId?: string | null;
        baseInr: number;
        mrpInr: number;
      }) => {
        const variantMatch = opts.variantId
          ? rows.find(
              (r) => r.productId === opts.productId && r.variantId === opts.variantId,
            )
          : undefined;
        const productMatch = !variantMatch
          ? rows.find((r) => r.productId === opts.productId && !r.variantId)
          : undefined;
        const chosen = variantMatch || productMatch;

        if (chosen) {
          const pl = listMap.get(chosen.priceListId);
          const price = Number(chosen.price);
          const mrp = Number(chosen.mrp);
          const rate = params.exchangeRate || 1;
          const priceInr = rate > 0 ? Number((price / rate).toFixed(2)) : price;
          const mrpInr = rate > 0 ? Number((mrp / rate).toFixed(2)) : mrp;
          return {
            price,
            mrp,
            priceInr,
            mrpInr,
            taxMode:
              pl?.taxMode === 'TAX_INCLUSIVE'
                ? ('TAX_INCLUSIVE' as const)
                : ('TAX_EXCLUSIVE' as const),
            priceSource: variantMatch
              ? ('VARIANT_REGIONAL_OVERRIDE' as const)
              : ('PRODUCT_REGIONAL_OVERRIDE' as const),
            priceListId: pl?.id || null,
            priceListName: pl?.name || null,
          };
        }

        const price = Number((opts.baseInr * (params.exchangeRate || 1)).toFixed(2));
        const mrp = Number((opts.mrpInr * (params.exchangeRate || 1)).toFixed(2));
        return {
          price,
          mrp,
          priceInr: opts.baseInr,
          mrpInr: opts.mrpInr,
          taxMode: defaultTaxMode,
          priceSource: 'BASE_CONVERTED' as const,
          priceListId: defaultList?.id || null,
          priceListName: defaultList?.name || null,
        };
      },
    };
  }

  async upsertPriceList(
    body: {
      id?: string;
      name: string;
      currencyCode: string;
      countryCode?: string | null;
      regionCode?: string | null;
      priority?: number;
      taxMode?: string;
      isDefault?: boolean;
      isActive?: boolean;
      startsAt?: string | null;
      endsAt?: string | null;
    },
    actor?: { adminUserId?: string; email?: string },
  ) {
    if (!body.name?.trim()) {
      throw new BadRequestException('Price list name is required');
    }
    const cleanCurrency = body.currencyCode?.trim().toUpperCase();
    if (!cleanCurrency || cleanCurrency.length !== 3) {
      throw new BadRequestException('Valid 3-letter currency code is required');
    }
    const cleanCountry = body.countryCode?.trim()
      ? body.countryCode.trim().toUpperCase()
      : null;
    if (cleanCountry && !/^[A-Z]{2}$/.test(cleanCountry)) {
      throw new BadRequestException('Country code must be 2-letter ISO code');
    }
    const cleanRegion = body.regionCode?.trim()
      ? body.regionCode.trim().toUpperCase()
      : null;
    const taxMode = body.taxMode === 'TAX_INCLUSIVE' ? 'TAX_INCLUSIVE' : 'TAX_EXCLUSIVE';
    const startsAt = body.startsAt ? new Date(body.startsAt) : null;
    const endsAt = body.endsAt ? new Date(body.endsAt) : null;
    if (startsAt && endsAt && startsAt > endsAt) {
      throw new BadRequestException('Price list start date must precede end date');
    }

    const before = body.id
      ? await this.prisma.priceList.findUnique({ where: { id: body.id } })
      : null;

    const record = body.id
      ? await this.prisma.priceList.update({
          where: { id: body.id },
          data: {
            name: body.name.trim(),
            currencyCode: cleanCurrency,
            countryCode: cleanCountry,
            regionCode: cleanRegion,
            priority: Number(body.priority ?? 0),
            taxMode,
            isDefault: Boolean(body.isDefault),
            isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
            startsAt,
            endsAt,
          },
        })
      : await this.prisma.priceList.create({
          data: {
            name: body.name.trim(),
            currencyCode: cleanCurrency,
            countryCode: cleanCountry,
            regionCode: cleanRegion,
            priority: Number(body.priority ?? 0),
            taxMode,
            isDefault: Boolean(body.isDefault),
            isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
            startsAt,
            endsAt,
          },
        });

    await this.redis.delByPrefix('ctx:');
    await this.prisma.auditLog.create({
      data: {
        adminUserId: actor?.adminUserId,
        actorEmail: actor?.email,
        action: body.id ? 'PRICE_LIST_UPDATED' : 'PRICE_LIST_CREATED',
        resource: 'regional_pricing',
        resourceId: record.id,
        beforeData: before ? { name: before.name, currencyCode: before.currencyCode, taxMode: before.taxMode } : undefined,
        afterData: {
          name: record.name,
          currencyCode: record.currencyCode,
          countryCode: record.countryCode,
          regionCode: record.regionCode,
          priority: record.priority,
          taxMode: record.taxMode,
          isActive: record.isActive,
        },
      },
    });
    return record;
  }

  async deletePriceList(id: string, actor?: { adminUserId?: string; email?: string }) {
    const existing = await this.prisma.priceList.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Price list not found');
    await this.prisma.priceList.delete({ where: { id } });
    await this.redis.delByPrefix('ctx:');
    await this.prisma.auditLog.create({
      data: {
        adminUserId: actor?.adminUserId,
        actorEmail: actor?.email,
        action: 'PRICE_LIST_DELETED',
        resource: 'regional_pricing',
        resourceId: id,
        beforeData: { name: existing.name, currencyCode: existing.currencyCode },
      },
    });
    return { deleted: true };
  }

  async upsertProductPrice(
    body: {
      priceListId: string;
      productId: string;
      variantId?: string | null;
      price: number;
      mrp: number;
      startsAt?: string | null;
      endsAt?: string | null;
    },
    actor?: { adminUserId?: string; email?: string },
  ) {
    const price = Number(body.price);
    const mrp = Number(body.mrp);
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(mrp) || mrp < price) {
      throw new BadRequestException('Price must be positive and MRP must be >= Price');
    }
    const [pl, product] = await Promise.all([
      this.prisma.priceList.findUnique({ where: { id: body.priceListId } }),
      this.prisma.product.findUnique({ where: { id: body.productId } }),
    ]);
    if (!pl) throw new NotFoundException('Price list not found');
    if (!product) throw new NotFoundException('Product not found');

    const variantId = body.variantId?.trim() || null;
    if (variantId) {
      const variant = await this.prisma.productVariant.findFirst({
        where: { id: variantId, productId: product.id },
      });
      if (!variant) throw new NotFoundException('Product variant not found for product');
    }

    const startsAt = body.startsAt ? new Date(body.startsAt) : null;
    const endsAt = body.endsAt ? new Date(body.endsAt) : null;
    if (startsAt && endsAt && startsAt > endsAt) {
      throw new BadRequestException('Schedule start date must precede end date');
    }

    const existing = await this.prisma.productPrice.findFirst({
      where: {
        priceListId: pl.id,
        productId: product.id,
        variantId,
      },
    });

    const record = existing
      ? await this.prisma.productPrice.update({
          where: { id: existing.id },
          data: { price, mrp, startsAt, endsAt },
        })
      : await this.prisma.productPrice.create({
          data: {
            priceListId: pl.id,
            productId: product.id,
            variantId,
            price,
            mrp,
            startsAt,
            endsAt,
          },
        });

    await this.redis.delByPrefix('ctx:');
    await this.prisma.auditLog.create({
      data: {
        adminUserId: actor?.adminUserId,
        actorEmail: actor?.email,
        action: existing ? 'REGIONAL_PRICE_UPDATED' : 'REGIONAL_PRICE_CREATED',
        resource: 'regional_pricing',
        resourceId: record.id,
        beforeData: existing
          ? { price: Number(existing.price), mrp: Number(existing.mrp), variantId: existing.variantId }
          : undefined,
        afterData: {
          priceListName: pl.name,
          currencyCode: pl.currencyCode,
          countryCode: pl.countryCode,
          productId: product.id,
          productSku: product.sku,
          variantId,
          price,
          mrp,
          startsAt: startsAt?.toISOString() || null,
          endsAt: endsAt?.toISOString() || null,
        },
      },
    });
    return record;
  }

  async deleteProductPrice(id: string, actor?: { adminUserId?: string; email?: string }) {
    const existing = await this.prisma.productPrice.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Regional price override not found');
    await this.prisma.productPrice.delete({ where: { id } });
    await this.redis.delByPrefix('ctx:');
    await this.prisma.auditLog.create({
      data: {
        adminUserId: actor?.adminUserId,
        actorEmail: actor?.email,
        action: 'REGIONAL_PRICE_DELETED',
        resource: 'regional_pricing',
        resourceId: id,
        beforeData: {
          priceListId: existing.priceListId,
          productId: existing.productId,
          variantId: existing.variantId,
          price: Number(existing.price),
        },
      },
    });
    return { deleted: true };
  }
}
