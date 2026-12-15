import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/audit.service';

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async releaseExpiredReservations(): Promise<number> {
    const expired = await this.prisma.stockReservation.findMany({
      where: {
        status: 'ACTIVE',
        expiresAt: { lt: new Date() },
      },
    });

    for (const res of expired) {
      await this.prisma.$transaction([
        this.prisma.stockReservation.update({
          where: { id: res.id },
          data: { status: 'EXPIRED', releasedAt: new Date() },
        }),
        this.prisma.inventoryItem.update({
          where: { id: res.inventoryItemId },
          data: { reserved: { decrement: res.quantity } },
        }),
        this.prisma.stockMovement.create({
          data: {
            inventoryItemId: res.inventoryItemId,
            type: 'RELEASE',
            quantityDelta: res.quantity,
            referenceType: 'CHECKOUT_EXPIRY',
            referenceId: res.checkoutSession,
            reason: 'Expired checkout stock reservation automatically released',
          },
        }),
      ]);
    }
    return expired.length;
  }

  async expandBundleComponentsForItems(
    client: { product: any },
    items: Array<{ productId: string; variantId?: string | null; quantity: number }>,
  ): Promise<Array<{ productId: string; variantId: string | null; quantity: number }>> {
    const demandMap = new Map<string, { productId: string; variantId: string | null; quantity: number }>();
    const addDemand = (productId: string, variantId: string | null, qty: number) => {
      const key = `${productId}:${variantId || 'BASE'}`;
      const cur = demandMap.get(key);
      if (cur) cur.quantity += qty;
      else demandMap.set(key, { productId, variantId, quantity: qty });
    };

    for (const item of items) {
      const qty = Math.max(1, Math.round(item.quantity));
      const prod = await client.product.findUnique({
        where: { id: item.productId },
        include: { bundleParents: true },
      });
      if (!prod) {
        throw new NotFoundException(`Product ${item.productId} not found`);
      }
      if (prod.productType === 'BUNDLE' || prod.bundleParents.length > 0) {
        if (prod.bundleParents.length === 0) {
          throw new BadRequestException(`Bundle product ${prod.name} has no configured components`);
        }
        for (const bp of prod.bundleParents) {
          addDemand(bp.componentId, bp.componentVariantId || null, qty * bp.quantity);
        }
      } else {
        addDemand(item.productId, item.variantId || null, qty);
      }
    }

    return Array.from(demandMap.values());
  }

  async reserveForCheckout(
    checkoutSession: string,
    items: Array<{ productId: string; variantId?: string | null; quantity: number }>,
    ttlMinutes = 15,
  ) {
    await this.releaseExpiredReservations();
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);
    const createdReservations: string[] = [];

    await this.prisma.$transaction(async (tx) => {
      const expandedItems = await this.expandBundleComponentsForItems(tx, items);
      for (const item of expandedItems) {
        const invItems = await tx.inventoryItem.findMany({
          where: {
            productId: item.productId,
            ...(item.variantId ? { variantId: item.variantId } : {}),
          },
          orderBy: { onHand: 'desc' },
        });

        const target = invItems.find(
          (i) => i.onHand - i.reserved >= item.quantity,
        );
        if (!target) {
          throw new BadRequestException(
            `Insufficient stock available for product component ${item.productId}`,
          );
        }

        await tx.inventoryItem.update({
          where: { id: target.id },
          data: { reserved: { increment: item.quantity } },
        });

        const reservation = await tx.stockReservation.create({
          data: {
            inventoryItemId: target.id,
            checkoutSession,
            quantity: item.quantity,
            status: 'ACTIVE',
            expiresAt,
          },
        });

        await tx.stockMovement.create({
          data: {
            inventoryItemId: target.id,
            type: 'RESERVATION',
            quantityDelta: -item.quantity,
            referenceType: 'CHECKOUT',
            referenceId: checkoutSession,
            reason: 'Temporary prepaid checkout stock reservation',
          },
        });

        createdReservations.push(reservation.id);
      }
    });

    return { checkoutSession, expiresAt, reservationIds: createdReservations };
  }

  async allocateReservationsForOrder(checkoutSession: string, orderNumber: string) {
    const reservations = await this.prisma.stockReservation.findMany({
      where: { checkoutSession, status: 'ACTIVE' },
    });

    await this.prisma.$transaction(async (tx) => {
      for (const res of reservations) {
        await tx.stockReservation.update({
          where: { id: res.id },
          data: { status: 'ALLOCATED' },
        });
        await tx.inventoryItem.update({
          where: { id: res.inventoryItemId },
          data: {
            onHand: { decrement: res.quantity },
            reserved: { decrement: res.quantity },
          },
        });
        await tx.stockMovement.create({
          data: {
            inventoryItemId: res.inventoryItemId,
            type: 'ALLOCATION',
            quantityDelta: -res.quantity,
            referenceType: 'ORDER',
            referenceId: orderNumber,
            reason: 'Confirmed prepaid order inventory allocation',
          },
        });
      }
    });
  }

  async releaseReservationsForSession(checkoutSession: string, reason = 'Payment failed or cancelled') {
    const reservations = await this.prisma.stockReservation.findMany({
      where: { checkoutSession, status: 'ACTIVE' },
    });
    for (const res of reservations) {
      await this.prisma.$transaction([
        this.prisma.stockReservation.update({
          where: { id: res.id },
          data: { status: 'RELEASED', releasedAt: new Date() },
        }),
        this.prisma.inventoryItem.update({
          where: { id: res.inventoryItemId },
          data: { reserved: { decrement: res.quantity } },
        }),
        this.prisma.stockMovement.create({
          data: {
            inventoryItemId: res.inventoryItemId,
            type: 'RELEASE',
            quantityDelta: res.quantity,
            referenceType: 'CHECKOUT',
            referenceId: checkoutSession,
            reason,
          },
        }),
      ]);
    }
  }

  async listInventory(warehouseId?: string) {
    return this.prisma.inventoryItem.findMany({
      where: warehouseId ? { warehouseId } : undefined,
      include: {
        warehouse: true,
        product: { select: { id: true, name: true, sku: true, basePrice: true } },
        variant: { select: { id: true, title: true, sku: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async adjustStock(
    adminId: string,
    actorEmail: string,
    body: {
      inventoryItemId: string;
      quantityDelta: number;
      type?: string;
      reason: string;
    },
  ) {
    const item = await this.prisma.inventoryItem.findUnique({
      where: { id: body.inventoryItemId },
    });
    if (!item) throw new NotFoundException('Inventory item not found');

    const newOnHand = item.onHand + body.quantityDelta;
    if (newOnHand < item.reserved) {
      throw new BadRequestException('Cannot reduce stock below currently reserved quantity');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const inv = await tx.inventoryItem.update({
        where: { id: item.id },
        data: { onHand: newOnHand },
      });
      await tx.stockMovement.create({
        data: {
          inventoryItemId: item.id,
          type: body.type || 'ADJUSTMENT',
          quantityDelta: body.quantityDelta,
          reason: body.reason,
          actorId: adminId,
        },
      });
      return inv;
    });

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'INVENTORY_ADJUST',
      resource: 'inventory_items',
      resourceId: item.id,
      beforeData: { onHand: item.onHand },
      afterData: { onHand: updated.onHand, reason: body.reason },
    });

    return updated;
  }

  async transferStock(body: {
    fromWarehouseId: string;
    toWarehouseId: string;
    productId: string;
    variantId?: string;
    quantity: number;
    notes?: string;
  }) {
    if (body.fromWarehouseId === body.toWarehouseId) {
      throw new BadRequestException('Source and destination warehouses must differ');
    }
    const source = await this.prisma.inventoryItem.findFirst({
      where: {
        warehouseId: body.fromWarehouseId,
        productId: body.productId,
        variantId: body.variantId || null,
      },
    });
    if (!source || source.onHand - source.reserved < body.quantity) {
      throw new BadRequestException('Insufficient available stock in source warehouse');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.inventoryItem.update({
        where: { id: source.id },
        data: { onHand: { decrement: body.quantity } },
      });
      await tx.stockMovement.create({
        data: {
          inventoryItemId: source.id,
          type: 'TRANSFER_OUT',
          quantityDelta: -body.quantity,
          reason: body.notes || 'Warehouse stock transfer out',
        },
      });

      const destExisting = await tx.inventoryItem.findFirst({
        where: {
          warehouseId: body.toWarehouseId,
          productId: body.productId,
          variantId: body.variantId || null,
        },
      });

      const dest = destExisting
        ? await tx.inventoryItem.update({
            where: { id: destExisting.id },
            data: { onHand: { increment: body.quantity } },
          })
        : await tx.inventoryItem.create({
            data: {
              warehouseId: body.toWarehouseId,
              productId: body.productId,
              variantId: body.variantId || null,
              onHand: body.quantity,
            },
          });

      await tx.stockMovement.create({
        data: {
          inventoryItemId: dest.id,
          type: 'TRANSFER_IN',
          quantityDelta: body.quantity,
          reason: body.notes || 'Warehouse stock transfer in',
        },
      });

      return tx.stockTransfer.create({
        data: {
          fromWarehouseId: body.fromWarehouseId,
          toWarehouseId: body.toWarehouseId,
          productId: body.productId,
          variantId: body.variantId || null,
          quantity: body.quantity,
          status: 'COMPLETED',
          notes: body.notes,
          completedAt: new Date(),
        },
      });
    });
  }
}
