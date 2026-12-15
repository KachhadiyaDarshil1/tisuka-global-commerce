import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@gcp/shared';
import { InventoryService } from './inventory.service';
import {
  AdminAuthGuard,
  AuthenticatedAdmin,
  CurrentAdmin,
  RequirePermissions,
} from '../../common/auth-context';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('Admin Inventory, Warehouses & Suppliers')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('api/v1/admin')
export class InventoryController {
  constructor(
    private readonly inventory: InventoryService,
    private readonly prisma: PrismaService,
  ) {}

  @RequirePermissions(PERMISSIONS.INVENTORY_VIEW)
  @Get('inventory')
  async listInventory(@Query('warehouseId') warehouseId?: string) {
    const data = await this.inventory.listInventory(warehouseId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_VIEW)
  @Get('inventory/movements')
  async listMovements() {
    const data = await this.prisma.stockMovement.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        inventoryItem: {
          include: {
            product: { select: { name: true, sku: true } },
            warehouse: { select: { name: true, code: true } },
          },
        },
      },
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_ADJUST)
  @Post('inventory/adjust')
  async adjustStock(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body()
    body: {
      inventoryItemId: string;
      quantityDelta: number;
      type?: string;
      reason: string;
    },
  ) {
    const data = await this.inventory.adjustStock(
      admin.adminUserId,
      admin.email,
      body,
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_TRANSFER)
  @Post('inventory/transfer')
  async transferStock(@Body() body: any) {
    const data = await this.inventory.transferStock(body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WAREHOUSES_MANAGE)
  @Get('warehouses')
  async listWarehouses() {
    const data = await this.prisma.warehouse.findMany({
      include: { _count: { select: { inventoryItems: true } } },
      orderBy: { isDefault: 'desc' },
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WAREHOUSES_MANAGE)
  @Post('warehouses')
  async createWarehouse(@Body() body: any) {
    const data = await this.prisma.warehouse.create({ data: body });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SUPPLIERS_MANAGE)
  @Get('suppliers')
  async listSuppliers() {
    const [suppliers, purchaseOrders] = await Promise.all([
      this.prisma.supplier.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.purchaseOrder.findMany({
        include: { supplier: true, warehouse: true, items: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return { success: true, data: { suppliers, purchaseOrders } };
  }

  @RequirePermissions(PERMISSIONS.SUPPLIERS_MANAGE)
  @Post('suppliers')
  async createSupplier(@Body() body: any) {
    const data = await this.prisma.supplier.create({ data: body });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SUPPLIERS_MANAGE)
  @Post('purchase-orders')
  async createPurchaseOrder(@Body() body: any) {
    const poNumber = `PO-${Date.now()}`;
    const data = await this.prisma.purchaseOrder.create({
      data: {
        poNumber,
        supplierId: body.supplierId,
        warehouseId: body.warehouseId,
        status: 'ORDERED',
        totalAmount: body.totalAmount || 0,
        currency: body.currency || 'INR',
        ...(body.productId
          ? {
              items: {
                create: {
                  productId: body.productId,
                  sku: body.sku || 'SKU',
                  orderedQty: Number(body.quantity || 10),
                  unitCost: Number(body.unitCost || 0),
                },
              },
            }
          : {}),
      },
      include: { items: true },
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_ADJUST)
  @Post('purchase-orders/:id/receive')
  async receivePurchaseOrder(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() body: { notes?: string },
  ) {
    const po = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!po) return { success: false, message: 'Purchase order not found' };

    const receipt = await this.prisma.$transaction(async (tx) => {
      const grn = await tx.goodsReceipt.create({
        data: {
          purchaseOrderId: po.id,
          receiptNumber: `GRN-${Date.now()}`,
          notes: body.notes || 'Goods received into warehouse inventory',
          receivedBy: admin.email,
        },
      });
      await tx.purchaseOrder.update({
        where: { id: po.id },
        data: { status: 'RECEIVED' },
      });
      for (const item of po.items) {
        const pendingQty = Math.max(0, item.orderedQty - item.receivedQty);
        if (pendingQty <= 0) continue;
        await tx.purchaseOrderItem.update({
          where: { id: item.id },
          data: { receivedQty: item.orderedQty },
        });
        const inv = await tx.inventoryItem.findFirst({
          where: { warehouseId: po.warehouseId, productId: item.productId },
        });
        if (inv) {
          await tx.inventoryItem.update({
            where: { id: inv.id },
            data: { onHand: { increment: pendingQty } },
          });
          await tx.stockMovement.create({
            data: {
              inventoryItemId: inv.id,
              type: 'RECEIPT',
              quantityDelta: pendingQty,
              referenceType: 'PURCHASE_ORDER',
              referenceId: po.poNumber,
              reason: `GRN ${grn.receiptNumber}`,
              actorId: admin.adminUserId,
            },
          });
        }
      }
      return grn;
    });
    return { success: true, data: receipt };
  }
}
