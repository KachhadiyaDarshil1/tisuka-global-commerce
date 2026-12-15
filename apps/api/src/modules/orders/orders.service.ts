import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/audit.service';
import * as crypto from 'crypto';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  evaluateCancellationEligibility(order: {
    status: string;
    shipments?: Array<{ status: string }>;
    cancellation?: { status: string; reason?: string } | null;
  }) {
    if (order.cancellation?.status === 'REQUESTED') {
      return {
        eligible: false,
        mode: 'PENDING_ADMIN_REVIEW',
        reason: 'Cancellation request already submitted and awaiting operations approval',
      };
    }
    if (
      order.cancellation?.status === 'APPROVED' ||
      ['CANCELLED', 'REFUNDED', 'RETURNED'].includes(order.status)
    ) {
      return {
        eligible: false,
        mode: 'CLOSED',
        reason: 'Order is already cancelled or closed',
      };
    }
    const dispatched = (order.shipments || []).some((s) =>
      ['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(s.status),
    );
    if (dispatched || ['SHIPPED', 'IN_TRANSIT', 'DELIVERED'].includes(order.status)) {
      return {
        eligible: false,
        mode: 'RETURN_REQUIRED',
        reason: 'Order has already left the warehouse; submit a return request after delivery',
      };
    }
    if (order.status === 'CONFIRMED' && (order.shipments || []).length === 0) {
      return {
        eligible: true,
        mode: 'PRE_DISPATCH_INSTANT',
        reason: 'Eligible for instant pre-dispatch cancellation and prepaid refund initiation',
      };
    }
    if (['CONFIRMED', 'PROCESSING', 'PACKED'].includes(order.status)) {
      return {
        eligible: true,
        mode: 'PRE_DISPATCH_APPROVAL',
        reason: 'Warehouse preparation started; cancellation requires operations approval before refund and restock',
      };
    }
    return {
      eligible: false,
      mode: 'INELIGIBLE',
      reason: `Order in status ${order.status} is not eligible for cancellation`,
    };
  }

  private async restockItemsTransaction(
    tx: any,
    items: Array<{ productId: string; variantId?: string | null; quantity: number }>,
    referenceType: string,
    referenceId: string,
    reason: string,
    actorId?: string,
  ) {
    for (const item of items) {
      if (item.quantity <= 0) continue;
      const prod = await tx.product.findUnique({
        where: { id: item.productId },
        include: { bundleParents: true },
      });
      const targets =
        prod && (prod.productType === 'BUNDLE' || prod.bundleParents.length > 0)
          ? prod.bundleParents.map((bp: any) => ({
              productId: bp.componentId,
              variantId: bp.componentVariantId || null,
              quantity: item.quantity * bp.quantity,
            }))
          : [
              {
                productId: item.productId,
                variantId: item.variantId || null,
                quantity: item.quantity,
              },
            ];

      for (const target of targets) {
        const inv = await tx.inventoryItem.findFirst({
          where: {
            productId: target.productId,
            ...(target.variantId ? { variantId: target.variantId } : {}),
          },
          orderBy: { onHand: 'desc' },
        });
        if (inv) {
          await tx.inventoryItem.update({
            where: { id: inv.id },
            data: { onHand: { increment: target.quantity } },
          });
          await tx.stockMovement.create({
            data: {
              inventoryItemId: inv.id,
              type: 'RELEASE',
              quantityDelta: target.quantity,
              referenceType,
              referenceId,
              reason,
              actorId,
            },
          });
        }
      }
    }
  }

  private async createProcessingRefundInTx(
    tx: any,
    order: { id: string; orderNumber: string; userId: string; currencyCode: string; totalAmount: any },
    amount: number,
    reason: string,
    idempotencyKey: string,
    actorId?: string,
  ) {
    const existing = await tx.refund.findUnique({ where: { idempotencyKey } });
    if (existing) return existing;

    const txRecord = await tx.paymentTransaction.findFirst({
      where: {
        orderId: order.id,
        signatureValid: true,
        status: { in: ['CAPTURED', 'PARTIALLY_REFUNDED'] },
      },
    });
    if (!txRecord) return null;

    const priorRefunds = await tx.refund.findMany({
      where: { orderId: order.id, status: { notIn: ['REJECTED', 'FAILED'] } },
    });
    const committed = priorRefunds.reduce((s: number, r: any) => s + Number(r.amount), 0);
    const remaining = Math.max(0, Number(txRecord.amount) - committed);
    const finalAmt = Number(Math.min(remaining, amount).toFixed(2));
    if (finalAmt <= 0) return null;

    const refundNumber = `REF-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const ref = await tx.refund.create({
      data: {
        orderId: order.id,
        refundNumber,
        idempotencyKey,
        amount: finalAmt,
        currencyCode: order.currencyCode,
        type: finalAmt >= Number(order.totalAmount) ? 'FULL' : 'PARTIAL',
        status: 'PROCESSING',
        reason,
        approvedBy: actorId || null,
        attemptCount: 1,
        lastAttemptAt: new Date(),
      },
    });

    await tx.paymentRefund.create({
      data: {
        paymentTransactionId: txRecord.id,
        refundId: ref.id,
        amount: finalAmt,
        currencyCode: order.currencyCode,
        status: 'PROCESSING',
        reason,
      },
    });

    await tx.notification.create({
      data: {
        userId: order.userId,
        type: 'PAYMENT',
        title: `Refund ${refundNumber} Initiated`,
        message: `Prepaid refund of ${order.currencyCode} ${finalAmt} initiated and awaiting gateway confirmation.`,
        linkUrl: `/account/refunds`,
      },
    });

    return ref;
  }

  async listCustomerOrders(userId: string) {
    const orders = await this.prisma.order.findMany({
      where: { userId },
      include: {
        items: true,
        shipments: { include: { trackingEvents: { orderBy: { occurredAt: 'desc' } } } },
        cancellation: true,
        refunds: true,
      },
      orderBy: { placedAt: 'desc' },
    });
    return orders.map((o) => ({
      ...o,
      cancellationEligibility: this.evaluateCancellationEligibility(o),
    }));
  }

  async getCustomerOrder(userId: string, orderNumber: string) {
    const order = await this.prisma.order.findFirst({
      where: { userId, orderNumber },
      include: {
        items: true,
        addresses: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        paymentTransactions: true,
        shipments: { include: { trackingEvents: { orderBy: { occurredAt: 'desc' } } } },
        cancellation: true,
        returnRequests: { include: { items: true } },
        refunds: true,
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return {
      ...order,
      cancellationEligibility: this.evaluateCancellationEligibility(order),
    };
  }

  async trackOrder(orderNumber: string) {
    const order = await this.prisma.order.findUnique({
      where: { orderNumber: orderNumber.trim() },
      select: {
        orderNumber: true,
        status: true,
        paymentStatus: true,
        paymentType: true,
        currencyCode: true,
        totalAmount: true,
        countryCode: true,
        placedAt: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        shipments: {
          include: { trackingEvents: { orderBy: { occurredAt: 'desc' } } },
        },
        items: {
          select: { productName: true, variantTitle: true, quantity: true, imageUrl: true },
        },
      },
    });
    if (!order) throw new NotFoundException('Order number not found');
    return order;
  }

  async cancelCustomerOrder(
    userId: string,
    orderNumber: string,
    reason: string,
    requestApproval = false,
  ) {
    const cleanReason = (reason || '').trim() || 'Customer requested pre-dispatch cancellation';
    const order = await this.prisma.order.findFirst({
      where: { userId, orderNumber },
      include: { items: true, shipments: true, cancellation: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const elig = this.evaluateCancellationEligibility(order);
    if (!elig.eligible) {
      if (elig.mode === 'PENDING_ADMIN_REVIEW' || elig.mode === 'CLOSED') {
        throw new ConflictException(elig.reason);
      }
      throw new BadRequestException(elig.reason);
    }

    if (elig.mode === 'PRE_DISPATCH_INSTANT' && !requestApproval) {
      return this.prisma.$transaction(async (tx) => {
        const claimed = await tx.order.updateMany({
          where: { id: order.id, status: 'CONFIRMED' },
          data: { status: 'CANCELLED' },
        });
        if (claimed.count === 0) {
          throw new ConflictException('Order status changed concurrently; please refresh and retry');
        }
        const refund = await this.createProcessingRefundInTx(
          tx,
          order,
          Number(order.totalAmount),
          `Pre-dispatch cancellation refund (${order.orderNumber}): ${cleanReason}`,
          `cancel_${order.id}`,
          userId,
        );
        await tx.orderCancellation.create({
          data: {
            orderId: order.id,
            reason: cleanReason,
            cancelledBy: 'CUSTOMER',
            status: 'APPROVED',
            reviewedBy: 'AUTO_PRE_DISPATCH',
            reviewedAt: new Date(),
            refundAmount: refund ? Number(refund.amount) : Number(order.totalAmount),
            refundId: refund?.id || null,
          },
        });
        await tx.orderStatusHistory.create({
          data: { orderId: order.id, status: 'CANCELLED', comment: cleanReason, actorId: userId },
        });
        await this.restockItemsTransaction(
          tx,
          order.items,
          'ORDER_CANCELLATION',
          order.id,
          `Pre-dispatch cancellation restock (${order.orderNumber}): ${cleanReason}`,
          userId,
        );
        return tx.order.findUnique({ where: { id: order.id }, include: { cancellation: true, refunds: true } });
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.order.updateMany({
        where: { id: order.id, status: { in: ['CONFIRMED', 'PROCESSING', 'PACKED'] } },
        data: { status: 'CANCELLATION_REQUESTED' },
      });
      if (claimed.count === 0) {
        throw new ConflictException('Order could not be queued for cancellation approval');
      }
      await tx.orderCancellation.create({
        data: {
          orderId: order.id,
          reason: cleanReason,
          cancelledBy: 'CUSTOMER',
          status: 'REQUESTED',
          refundAmount: Number(order.totalAmount),
        },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: 'CANCELLATION_REQUESTED',
          comment: cleanReason,
          actorId: userId,
        },
      });
      await tx.notification.create({
        data: {
          userId,
          type: 'ORDER',
          title: `Cancellation Request Received (${order.orderNumber})`,
          message: 'Your cancellation request is under review by our fulfillment team.',
          linkUrl: `/account/orders/${order.orderNumber}`,
        },
      });
      return tx.order.findUnique({ where: { id: order.id }, include: { cancellation: true } });
    });
  }

  async adminReviewCancellation(
    adminId: string,
    actorEmail: string,
    cancellationId: string,
    decision: 'APPROVED' | 'REJECTED',
    reviewNote?: string,
  ) {
    const existing = await this.prisma.orderCancellation.findUnique({
      where: { id: cancellationId },
      include: { order: { include: { items: true, shipments: true } } },
    });
    if (!existing) throw new NotFoundException('Cancellation request not found');
    if (existing.status !== 'REQUESTED') {
      throw new ConflictException(`Cancellation request already ${existing.status}`);
    }

    if (decision === 'REJECTED') {
      const updated = await this.prisma.$transaction(async (tx) => {
        const claim = await tx.orderCancellation.updateMany({
          where: { id: cancellationId, status: 'REQUESTED' },
          data: {
            status: 'REJECTED',
            reviewedBy: actorEmail,
            reviewedAt: new Date(),
            reviewNote: reviewNote?.trim() || 'Fulfillment already committed for dispatch',
          },
        });
        if (claim.count === 0) {
          throw new ConflictException('Cancellation already processed concurrently');
        }
        await tx.order.update({
          where: { id: existing.orderId },
          data: { status: existing.order.shipments?.length ? 'PACKED' : 'PROCESSING' },
        });
        await tx.orderStatusHistory.create({
          data: {
            orderId: existing.orderId,
            status: existing.order.shipments?.length ? 'PACKED' : 'PROCESSING',
            comment: `Cancellation rejected: ${reviewNote || 'Order prepared for dispatch'}`,
            actorId: adminId,
          },
        });
        await tx.notification.create({
          data: {
            userId: existing.order.userId,
            type: 'ORDER',
            title: `Cancellation Request Declined (${existing.order.orderNumber})`,
            message: reviewNote || 'Your order has proceeded in fulfillment. You may request a return after delivery.',
            linkUrl: `/account/orders/${existing.order.orderNumber}`,
          },
        });
        return tx.orderCancellation.findUnique({ where: { id: cancellationId } });
      });

      await this.audit.log({
        adminUserId: adminId,
        actorEmail,
        action: 'ORDER_CANCELLATION_REJECTED',
        resource: 'order_cancellations',
        resourceId: cancellationId,
        afterData: { orderNumber: existing.order.orderNumber, reviewNote },
      });
      return updated;
    }

    const dispatched = (existing.order.shipments || []).some((s) =>
      ['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(s.status),
    );
    if (dispatched) {
      throw new BadRequestException('Cannot approve pre-dispatch cancellation after carrier pickup');
    }

    const approved = await this.prisma.$transaction(async (tx) => {
      const claim = await tx.orderCancellation.updateMany({
        where: { id: cancellationId, status: 'REQUESTED' },
        data: {
          status: 'APPROVED',
          reviewedBy: actorEmail,
          reviewedAt: new Date(),
          reviewNote: reviewNote?.trim() || 'Approved by operations before dispatch',
        },
      });
      if (claim.count === 0) {
        throw new ConflictException('Cancellation already processed concurrently');
      }

      const refund = await this.createProcessingRefundInTx(
        tx,
        existing.order,
        Number(existing.order.totalAmount),
        `Approved pre-dispatch cancellation (${existing.order.orderNumber}): ${existing.reason}`,
        `cancel_${existing.order.id}`,
        adminId,
      );

      await tx.orderCancellation.update({
        where: { id: cancellationId },
        data: {
          refundId: refund?.id || null,
          refundAmount: refund ? Number(refund.amount) : Number(existing.order.totalAmount),
        },
      });

      await tx.order.update({
        where: { id: existing.orderId },
        data: { status: 'CANCELLED' },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: existing.orderId,
          status: 'CANCELLED',
          comment: `Cancellation approved: ${reviewNote || existing.reason}`,
          actorId: adminId,
        },
      });

      await this.restockItemsTransaction(
        tx,
        existing.order.items,
        'ORDER_CANCELLATION',
        existing.order.id,
        `Approved cancellation restock (${existing.order.orderNumber})`,
        adminId,
      );

      return tx.orderCancellation.findUnique({ where: { id: cancellationId } });
    });

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'ORDER_CANCELLATION_APPROVED',
      resource: 'order_cancellations',
      resourceId: cancellationId,
      afterData: { orderNumber: existing.order.orderNumber, refundId: approved?.refundId },
    });

    return approved;
  }

  async getCustomerInvoice(userId: string, orderNumber: string) {
    const order = await this.getCustomerOrder(userId, orderNumber);
    return {
      invoiceNumber: order.invoiceNumber || `INV-${order.orderNumber}`,
      orderNumber: order.orderNumber,
      placedAt: order.placedAt,
      paymentType: order.paymentType,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      currencyCode: order.currencyCode,
      countryCode: order.countryCode,
      subtotal: Number(order.subtotal),
      discountAmount: Number(order.discountAmount),
      taxAmount: Number(order.taxAmount),
      shippingAmount: Number(order.shippingAmount),
      dutyEstimateAmount: Number(order.dutyEstimateAmount),
      totalAmount: Number(order.totalAmount),
      billingAddress: order.addresses.find((a) => a.type === 'BILLING') || order.addresses[0] || null,
      shippingAddress: order.addresses.find((a) => a.type === 'SHIPPING') || order.addresses[0] || null,
      items: order.items.map((it) => ({
        sku: it.sku,
        productName: it.productName,
        variantTitle: it.variantTitle,
        quantity: it.quantity,
        unitPrice: Number(it.unitPrice),
        totalAmount: Number(it.totalAmount),
      })),
      seller: {
        legalName: 'Tisuka Commerce Pvt. Ltd.',
        originHub: 'Indiranagar Logistics Park, Bengaluru 560038, India',
        taxNotice: 'Single-Seller Prepaid Verified Tax Invoice',
      },
    };
  }

  async getShippingLabel(orderNumber: string, trackingNumber: string) {
    const shipment = await this.prisma.shipment.findFirst({
      where: {
        trackingNumber,
        order: { orderNumber },
      },
      include: {
        order: {
          select: {
            orderNumber: true,
            countryCode: true,
            paymentType: true,
            items: { select: { sku: true, productName: true, quantity: true } },
          },
        },
        trackingEvents: { orderBy: { occurredAt: 'desc' }, take: 5 },
      },
    });
    if (!shipment) {
      throw new NotFoundException('Shipping label / AWB record not found');
    }
    return {
      orderNumber: shipment.order.orderNumber,
      trackingNumber: shipment.trackingNumber,
      carrierCode: shipment.carrierCode,
      manifestRef: shipment.manifestRef,
      status: shipment.status,
      destinationCountry: shipment.order.countryCode,
      paymentType: shipment.order.paymentType,
      estimatedDeliveryAt: shipment.estimatedAt,
      items: shipment.order.items,
      recentEvents: shipment.trackingEvents,
    };
  }

  async createReturnRequest(
    userId: string,
    body: { orderId: string; reasonCode: string; notes?: string; items: Array<{ orderItemId: string; quantity: number }> },
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id: body.orderId, userId },
      include: {
        items: true,
        returnRequests: {
          where: { status: { not: 'REJECTED' } },
          include: { items: true },
        },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== 'DELIVERED') {
      throw new BadRequestException('Returns can only be requested for delivered orders');
    }
    const reqItems = body.items || [];
    if (reqItems.length === 0) {
      throw new BadRequestException('Select at least one delivered item to return');
    }

    for (const reqIt of reqItems) {
      const ordItem = order.items.find((i) => i.id === reqIt.orderItemId);
      if (!ordItem) throw new BadRequestException('Invalid order item for return');
      const alreadyRequested = order.returnRequests.reduce(
        (s, r) =>
          s +
          r.items
            .filter((ri) => ri.orderItemId === reqIt.orderItemId)
            .reduce((is, ri) => is + ri.quantity, 0),
        0,
      );
      const qty = Math.round(Number(reqIt.quantity || 0));
      if (qty <= 0 || qty > ordItem.quantity - alreadyRequested) {
        throw new BadRequestException(
          `Return quantity (${qty}) exceeds remaining returnable quantity for ${ordItem.sku}`,
        );
      }
    }

    return this.prisma.returnRequest.create({
      data: {
        orderId: order.id,
        userId,
        reasonCode: body.reasonCode,
        notes: body.notes,
        status: 'REQUESTED',
        items: {
          create: reqItems.map((it) => ({
            orderItemId: it.orderItemId,
            quantity: Math.round(Number(it.quantity)),
          })),
        },
      },
      include: { items: true },
    });
  }

  async adminUpdateReturnStatus(
    adminId: string,
    actorEmail: string,
    returnId: string,
    body: {
      status?: string;
      returnCarrier?: string;
      returnTrackingNumber?: string;
      trackingUrl?: string;
    },
  ) {
    const existing = await this.prisma.returnRequest.findUnique({ where: { id: returnId } });
    if (!existing) throw new NotFoundException('Return request not found');

    if (body.status && !['REQUESTED', 'APPROVED', 'PICKUP_SCHEDULED', 'IN_TRANSIT', 'RECEIVED', 'REJECTED'].includes(body.status)) {
      throw new BadRequestException(
        'Cannot complete or restock a return via status update alone; complete warehouse inspection first.',
      );
    }

    const updated = await this.prisma.returnRequest.update({
      where: { id: returnId },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.returnCarrier !== undefined ? { returnCarrier: body.returnCarrier.trim() || null } : {}),
        ...(body.returnTrackingNumber !== undefined
          ? { returnTrackingNumber: body.returnTrackingNumber.trim() || null }
          : {}),
        ...(body.trackingUrl !== undefined ? { trackingUrl: body.trackingUrl.trim() || null } : {}),
      },
      include: { items: true, order: { select: { orderNumber: true } } },
    });

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'RETURN_STATUS_UPDATED',
      resource: 'return_requests',
      resourceId: returnId,
      beforeData: { status: existing.status },
      afterData: {
        status: updated.status,
        returnCarrier: updated.returnCarrier,
        returnTrackingNumber: updated.returnTrackingNumber,
      },
    });
    return updated;
  }

  async adminInspectReturn(
    adminId: string,
    actorEmail: string,
    returnId: string,
    body: {
      outcome: 'ACCEPTED' | 'PARTIALLY_ACCEPTED' | 'REJECTED' | 'DAMAGED';
      notes?: string;
      items: Array<{
        returnItemId: string;
        acceptedQty: number;
        damagedQty: number;
        rejectedQty: number;
        conditionNote?: string;
      }>;
      initiateRefund?: boolean;
      refundDamagedItems?: boolean;
    },
  ) {
    const validOutcomes = ['ACCEPTED', 'PARTIALLY_ACCEPTED', 'REJECTED', 'DAMAGED'];
    if (!validOutcomes.includes(body.outcome)) {
      throw new BadRequestException('Invalid warehouse inspection outcome');
    }

    const ret = await this.prisma.returnRequest.findUnique({
      where: { id: returnId },
      include: {
        order: true,
        items: { include: { orderItem: true } },
      },
    });
    if (!ret) throw new NotFoundException('Return request not found');
    if (ret.inspectedAt || ret.restockedAt) {
      throw new ConflictException('Warehouse inspection already finalized for this return request');
    }

    let calcRefundAmt = 0;
    const restockCandidates: Array<{ productId: string; variantId: string | null; quantity: number }> = [];
    const parsedItems: Array<{
      id: string;
      acceptedQty: number;
      damagedQty: number;
      rejectedQty: number;
      conditionNote?: string;
      outcomeLabel: string;
    }> = [];

    for (const ri of ret.items) {
      const row = (body.items || []).find((x) => x.returnItemId === ri.id);
      const aQty = row
        ? Math.max(0, Math.round(Number(row.acceptedQty)))
        : body.outcome === 'ACCEPTED'
          ? ri.quantity
          : 0;
      const dQty = row
        ? Math.max(0, Math.round(Number(row.damagedQty)))
        : body.outcome === 'DAMAGED'
          ? ri.quantity
          : 0;
      const rejQty = row
        ? Math.max(0, Math.round(Number(row.rejectedQty)))
        : body.outcome === 'REJECTED'
          ? ri.quantity
          : Math.max(0, ri.quantity - aQty - dQty);

      if (aQty + dQty + rejQty !== ri.quantity) {
        throw new BadRequestException(
          `Inspection quantities (${aQty} + ${dQty} + ${rejQty}) must equal requested return quantity (${ri.quantity})`,
        );
      }

      if (aQty > 0 && ['ACCEPTED', 'PARTIALLY_ACCEPTED'].includes(body.outcome)) {
        restockCandidates.push({
          productId: ri.orderItem.productId,
          variantId: ri.orderItem.variantId || null,
          quantity: aQty,
        });
        calcRefundAmt += Number(ri.orderItem.unitPrice) * aQty;
      }
      if (dQty > 0 && body.refundDamagedItems) {
        calcRefundAmt += Number(ri.orderItem.unitPrice) * dQty;
      }

      parsedItems.push({
        id: ri.id,
        acceptedQty: aQty,
        damagedQty: dQty,
        rejectedQty: rejQty,
        conditionNote: row?.conditionNote,
        outcomeLabel:
          aQty === ri.quantity
            ? 'ACCEPTED'
            : dQty === ri.quantity
              ? 'DAMAGED'
              : rejQty === ri.quantity
                ? 'REJECTED'
                : 'PARTIALLY_ACCEPTED',
      });
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const claim = await tx.returnRequest.updateMany({
        where: { id: returnId, inspectedAt: null, restockedAt: null },
        data: {
          inspectionOutcome: body.outcome,
          inspectionNotes: body.notes?.trim() || null,
          inspectedBy: actorEmail,
          inspectedAt: new Date(),
          status: body.outcome === 'REJECTED' ? 'REJECTED' : 'COMPLETED',
        },
      });
      if (claim.count === 0) {
        throw new ConflictException('Concurrent return inspection conflict');
      }

      for (const pi of parsedItems) {
        await tx.returnItem.update({
          where: { id: pi.id },
          data: {
            acceptedQty: pi.acceptedQty,
            damagedQty: pi.damagedQty,
            rejectedQty: pi.rejectedQty,
            inspectionOutcome: pi.outcomeLabel,
            ...(pi.conditionNote ? { conditionNote: pi.conditionNote } : {}),
          },
        });
      }

      if (restockCandidates.length > 0) {
        await this.restockItemsTransaction(
          tx,
          restockCandidates,
          'RETURN_INSPECTION',
          ret.id,
          `Warehouse inspection restock (${ret.order.orderNumber}, ${body.outcome})`,
          adminId,
        );
        await tx.returnRequest.update({
          where: { id: returnId },
          data: { restockedAt: new Date() },
        });
      }

      let refundRecord: any = null;
      if (body.initiateRefund !== false && calcRefundAmt > 0 && body.outcome !== 'REJECTED') {
        refundRecord = await this.createProcessingRefundInTx(
          tx,
          ret.order,
          Number(calcRefundAmt.toFixed(2)),
          `Inspected return refund (${ret.order.orderNumber}): ${body.outcome}`,
          `return_${ret.id}`,
          adminId,
        );
      }

      await tx.returnRequest.update({
        where: { id: returnId },
        data: {
          refundAmount: refundRecord ? Number(refundRecord.amount) : Number(calcRefundAmt.toFixed(2)),
          refundId: refundRecord?.id || null,
        },
      });

      await tx.notification.create({
        data: {
          userId: ret.userId,
          type: 'ORDER',
          title: `Return Inspection Completed (${ret.order.orderNumber})`,
          message: `Warehouse inspection outcome: ${body.outcome}.${refundRecord ? ` Refund ${refundRecord.refundNumber} initiated.` : ''}`,
          linkUrl: `/account/returns`,
        },
      });

      return tx.returnRequest.findUnique({
        where: { id: returnId },
        include: { items: true, order: { select: { orderNumber: true } } },
      });
    });

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'RETURN_WAREHOUSE_INSPECTED',
      resource: 'return_requests',
      resourceId: returnId,
      afterData: {
        outcome: body.outcome,
        restockedItems: restockCandidates.length,
        refundId: result?.refundId,
        refundAmount: result?.refundAmount ? Number(result.refundAmount) : 0,
      },
    });

    return result;
  }

  async createReplacementRequest(
    userId: string,
    body: { orderId: string; reason: string },
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id: body.orderId, userId },
    });
    if (!order) throw new NotFoundException('Order not found');

    return this.prisma.replacementRequest.create({
      data: {
        orderId: order.id,
        userId,
        reason: body.reason,
        status: 'REQUESTED',
      },
    });
  }

  async checkServiceability(postalCode: string, countryCode = 'IN') {
    const clean = postalCode.trim();
    const country = countryCode.toUpperCase();
    const c = await this.prisma.country.findUnique({ where: { code: country } });
    if (!c || !c.shippingAvailable) {
      return { serviceable: false, message: 'Shipping not yet enabled for this country' };
    }
    if (country === 'IN' && !/^\d{6}$/.test(clean)) {
      return { serviceable: false, message: 'Please enter a valid 6-digit Indian PIN code' };
    }
    return {
      serviceable: true,
      countryCode: country,
      postalCode: clean,
      carriers: country === 'IN' ? ['Shiprocket Express', 'BlueDart Air'] : ['DHL Express Worldwide', 'FedEx Priority'],
      estimatedDays: country === 'IN' ? '2–4 business days' : '3–6 business days',
      prepaidOnly: true,
    };
  }

  // ==================== ADMIN ORDERS & SHIPPING ====================

  async adminListOrders(status?: string) {
    return this.prisma.order.findMany({
      where: status ? { status } : undefined,
      include: {
        user: { select: { id: true, email: true, profile: true } },
        items: true,
        shipments: true,
        cancellation: true,
        paymentTransactions: true,
        refunds: true,
        notes: {
          orderBy: { createdAt: 'desc' },
          include: {
            adminUser: { select: { id: true, email: true, fullName: true } },
          },
        },
      },
      orderBy: { placedAt: 'desc' },
      take: 100,
    });
  }

  async adminAddOrderNote(
    adminId: string,
    actorEmail: string,
    orderId: string,
    note: string,
    isInternal = true,
  ) {
    const cleanNote = (note || '').trim();
    if (!cleanNote || cleanNote.length > 2000) {
      throw new BadRequestException('Order note is required and must be under 2000 characters');
    }
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true, orderNumber: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const created = await this.prisma.orderNote.create({
      data: {
        orderId,
        adminUserId: adminId,
        note: cleanNote,
        isInternal: isInternal ?? true,
      },
      include: {
        adminUser: { select: { id: true, email: true, fullName: true } },
      },
    });

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'ORDER_NOTE_ADDED',
      resource: 'orders',
      resourceId: orderId,
      afterData: { noteId: created.id, isInternal: created.isInternal },
    });

    return created;
  }

  async adminUpdateOrderStatus(
    adminId: string,
    actorEmail: string,
    orderId: string,
    status: string,
    comment?: string,
  ) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const o = await tx.order.update({
        where: { id: orderId },
        data: { status },
      });
      await tx.orderStatusHistory.create({
        data: { orderId, status, comment, actorId: adminId },
      });
      await tx.notification.create({
        data: {
          userId: order.userId,
          type: 'ORDER',
          title: `Order ${order.orderNumber} ${status}`,
          message: comment || `Your prepaid order status is now ${status}.`,
          linkUrl: `/account/orders/${order.orderNumber}`,
        },
      });
      return o;
    });

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'ORDER_STATUS_UPDATE',
      resource: 'orders',
      resourceId: orderId,
      beforeData: { status: order.status },
      afterData: { status },
    });

    return updated;
  }

  async adminCreateShipment(
    adminId: string,
    actorEmail: string,
    orderId: string,
    body: { carrierCode: string; trackingNumber?: string },
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const trackingNumber =
      body.trackingNumber?.trim() ||
      `AWB-${body.carrierCode.slice(0, 3).toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const shipment = await this.prisma.$transaction(async (tx) => {
      const sh = await tx.shipment.create({
        data: {
          orderId: order.id,
          carrierCode: body.carrierCode,
          trackingNumber,
          manifestRef: `MAN-${Date.now()}`,
          labelUrl: `/api/v1/orders/${order.orderNumber}/label/${trackingNumber}`,
          status: 'LABEL_CREATED',
          estimatedAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
          items: {
            create: order.items.map((it) => ({
              orderItemId: it.id,
              quantity: it.quantity,
            })),
          },
          trackingEvents: {
            create: {
              status: 'LABEL_CREATED',
              location: 'Bengaluru Flagship Hub',
              description: `Prepaid shipment manifest generated with ${body.carrierCode}`,
            },
          },
        },
        include: { trackingEvents: true },
      });

      await tx.order.update({
        where: { id: order.id },
        data: { status: 'PACKED' },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: 'PACKED',
          comment: `Shipment ${trackingNumber} created via ${body.carrierCode}`,
          actorId: adminId,
        },
      });
      return sh;
    });

    await this.audit.log({
      adminUserId: adminId,
      actorEmail,
      action: 'SHIPMENT_CREATED',
      resource: 'shipments',
      resourceId: shipment.id,
      afterData: shipment,
    });

    return shipment;
  }
}
