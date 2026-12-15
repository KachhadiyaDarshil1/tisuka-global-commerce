import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@gcp/shared';
import { GlobalCommerceService } from './global-commerce.service';
import {
  AdminAuthGuard,
  AuthenticatedAdmin,
  CurrentAdmin,
  RequirePermissions,
} from '../../common/auth-context';

@ApiTags('Global Commerce')
@Controller('api/v1')
export class GlobalCommerceController {
  constructor(private readonly service: GlobalCommerceService) {}

  @Get('commerce/context')
  async getContext(
    @Query('country') country?: string,
    @Query('currency') currency?: string,
    @Query('state') state?: string,
  ) {
    const data = await this.service.getCommerceContext(country, currency, state);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Get('admin/global-commerce')
  async adminOverview() {
    const data = await this.service.adminGetAll();
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Post('admin/global-commerce/countries')
  async upsertCountry(
    @Body()
    body: {
      code: string;
      name: string;
      defaultCurrency: string;
      defaultLanguage?: string;
      isActive?: boolean;
      shippingAvailable?: boolean;
      estimatedDutyRate?: number;
    },
  ) {
    const data = await this.service.upsertCountry(body);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Put('admin/global-commerce/rates')
  async updateRate(@Body() body: { fromCode: string; toCode: string; rate: number }) {
    const data = await this.service.updateCurrencyRate(
      body.fromCode,
      body.toCode,
      body.rate,
    );
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Get('admin/global-commerce/tax-preview')
  async previewTax(
    @Query('country') country = 'IN',
    @Query('state') state?: string,
    @Query('amount') amount = '100',
  ) {
    const data = await this.service.calculateZoneTaxBreakdown(country, state, Number(amount));
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Post('admin/global-commerce/tax-zones')
  async createTaxZone(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body()
    body: {
      name: string;
      countryCode: string;
      stateCode?: string | null;
      isActive?: boolean;
      taxClass?: string;
      rateName?: string;
      rate?: number;
      isCompound?: boolean;
    },
  ) {
    const data = await this.service.createTaxZone(body, {
      adminUserId: admin.adminUserId,
      email: admin.email,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Put('admin/global-commerce/tax-zones/:id')
  async updateTaxZone(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body()
    body: {
      rate: number;
      name: string;
      zoneName?: string;
      countryCode?: string;
      stateCode?: string | null;
      isActive?: boolean;
      taxClass?: string;
    },
  ) {
    const data = await this.service.updateTaxRate(id, body, {
      adminUserId: admin.adminUserId,
      email: admin.email,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Delete('admin/global-commerce/tax-zones/:id')
  async deleteTaxZone(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
  ) {
    const data = await this.service.deleteTaxZone(id, {
      adminUserId: admin.adminUserId,
      email: admin.email,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Post('admin/global-commerce/tax-zones/:zoneId/rules')
  async createTaxRule(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('zoneId') zoneId: string,
    @Body() body: { taxClass?: string; priority?: number },
  ) {
    const data = await this.service.createTaxRule(zoneId, body, {
      adminUserId: admin.adminUserId,
      email: admin.email,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Patch('admin/global-commerce/tax-rules/:id')
  async updateTaxRule(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { taxClass?: string; priority?: number },
  ) {
    const data = await this.service.updateTaxRule(id, body, {
      adminUserId: admin.adminUserId,
      email: admin.email,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Delete('admin/global-commerce/tax-rules/:id')
  async deleteTaxRule(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
  ) {
    const data = await this.service.deleteTaxRule(id, {
      adminUserId: admin.adminUserId,
      email: admin.email,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Post('admin/global-commerce/tax-rules/:ruleId/rates')
  async createTaxRate(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('ruleId') ruleId: string,
    @Body() body: { name: string; rate: number; isCompound?: boolean },
  ) {
    const data = await this.service.createTaxRate(ruleId, body, {
      adminUserId: admin.adminUserId,
      email: admin.email,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Patch('admin/global-commerce/tax-rates/:id')
  async updateTaxRateItem(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { name?: string; rate?: number; isCompound?: boolean },
  ) {
    const data = await this.service.updateTaxRateItem(id, body, {
      adminUserId: admin.adminUserId,
      email: admin.email,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Delete('admin/global-commerce/tax-rates/:id')
  async deleteTaxRate(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
  ) {
    const data = await this.service.deleteTaxRate(id, {
      adminUserId: admin.adminUserId,
      email: admin.email,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Get('admin/global-commerce/translations')
  async listTranslations() {
    const data = await this.service.listTranslations();
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Post('admin/global-commerce/translations')
  async upsertTranslation(
    @Body() body: { languageCode: string; namespace?: string; key: string; value: string },
  ) {
    const data = await this.service.upsertTranslation(body);
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Post('admin/global-commerce/price-lists')
  async upsertPriceList(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body()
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
  ) {
    const data = await this.service.upsertPriceList(body, {
      adminUserId: admin.adminUserId,
      email: admin.email,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Delete('admin/global-commerce/price-lists/:id')
  async deletePriceList(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
  ) {
    const data = await this.service.deletePriceList(id, {
      adminUserId: admin.adminUserId,
      email: admin.email,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Post('admin/global-commerce/product-prices')
  async upsertProductPrice(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body()
    body: {
      priceListId: string;
      productId: string;
      variantId?: string | null;
      price: number;
      mrp: number;
      startsAt?: string | null;
      endsAt?: string | null;
    },
  ) {
    const data = await this.service.upsertProductPrice(body, {
      adminUserId: admin.adminUserId,
      email: admin.email,
    });
    return { success: true, data };
  }

  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @RequirePermissions(PERMISSIONS.GLOBAL_COMMERCE_MANAGE)
  @Delete('admin/global-commerce/product-prices/:id')
  async deleteProductPrice(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
  ) {
    const data = await this.service.deleteProductPrice(id, {
      adminUserId: admin.adminUserId,
      email: admin.email,
    });
    return { success: true, data };
  }
}
