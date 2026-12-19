import { BadRequestException, Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CryptoService } from './crypto.service';

export interface ShiprocketCredentials {
  integrationId: string;
  email: string;
  password: string;
  pickupLocation: string;
  webhookSecret?: string;
}

@Injectable()
export class ShiprocketService {
  private readonly baseUrl = 'https://apiv2.shiprocket.in/v1/external';
  private tokenCache = new Map<string, { token: string; expiresAt: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
  ) {}

  async getCredentials(requireEnabled = true): Promise<ShiprocketCredentials | null> {
    const integration = await this.prisma.integration.findUnique({
      where: { code: 'SHIPROCKET' },
      include: { credentials: true },
    });
    if (!integration) return null;
    if (requireEnabled && !integration.isEnabled) return null;

    const apiKeyCred = integration.credentials.find((c) => c.keyName === 'apiKey');
    const apiSecretCred = integration.credentials.find((c) => c.keyName === 'apiSecret');
    const pickupCred = integration.credentials.find((c) => c.keyName === 'pickupLocation');
    const webhookCred = integration.credentials.find((c) => c.keyName === 'webhookSecret');

    const email = apiKeyCred ? this.crypto.decryptSecret(apiKeyCred.encryptedVal).trim() : '';
    const password = apiSecretCred ? this.crypto.decryptSecret(apiSecretCred.encryptedVal).trim() : '';
    if (!email || !password) return null;

    const cfg = (integration.config as Record<string, any> | null) || {};
    const pickupLocation =
      (pickupCred ? this.crypto.decryptSecret(pickupCred.encryptedVal).trim() : '') ||
      String(cfg.pickupLocation || '').trim() ||
      'Primary';

    const webhookSecret = webhookCred
      ? this.crypto.decryptSecret(webhookCred.encryptedVal).trim()
      : undefined;

    return {
      integrationId: integration.id,
      email,
      password,
      pickupLocation,
      webhookSecret,
    };
  }

  async getConfiguredWebhookSecret(): Promise<string | null> {
    const integration = await this.prisma.integration.findUnique({
      where: { code: 'SHIPROCKET' },
      include: { credentials: true },
    });
    const webhookCred = integration?.credentials.find((c) => c.keyName === 'webhookSecret');
    if (!webhookCred) return null;
    const val = this.crypto.decryptSecret(webhookCred.encryptedVal).trim();
    return val || null;
  }

  private credCacheKey(creds: Pick<ShiprocketCredentials, 'email' | 'password'>): string {
    return crypto.createHash('sha256').update(`${creds.email}:${creds.password}`).digest('hex');
  }

  async authenticate(
    creds: Pick<ShiprocketCredentials, 'email' | 'password'>,
    forceRefresh = false,
  ): Promise<string> {
    const key = this.credCacheKey(creds);
    const cached = this.tokenCache.get(key);
    if (!forceRefresh && cached && cached.expiresAt > Date.now() + 60_000) {
      return cached.token;
    }

    // Check PostgreSQL-persisted 8-day JWT cache so worker restarts / idle boots do not re-login repeatedly
    if (!forceRefresh) {
      try {
        const integ = await this.prisma.integration.findUnique({
          where: { code: 'SHIPROCKET' },
          select: { id: true, config: true },
        });
        const cfg = (integ?.config as Record<string, any> | null) || {};
        if (
          cfg.cachedTokenHash === key &&
          cfg.cachedTokenEncrypted &&
          Number(cfg.cachedTokenExpiresAt || 0) > Date.now() + 5 * 60_000
        ) {
          const decrypted = this.crypto.decryptSecret(String(cfg.cachedTokenEncrypted));
          if (decrypted) {
            const expiresAt = Number(cfg.cachedTokenExpiresAt);
            this.tokenCache.set(key, { token: decrypted, expiresAt });
            return decrypted;
          }
        }
      } catch {
        // Ignore cache read error and authenticate cleanly
      }
    }

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: creds.email, password: creds.password }),
      });
    } catch (err: any) {
      throw new BadRequestException(
        `Unable to reach Shiprocket API: ${err?.message || 'Network error'}`,
      );
    }

    const json: any = await res.json().catch(() => null);
    if (!res.ok || !json?.token) {
      const msg =
        json?.message ||
        (json?.errors ? Object.values(json.errors).flat().join(', ') : '') ||
        `Shiprocket login failed (HTTP ${res.status})`;
      throw new BadRequestException(`Shiprocket authentication failed: ${msg}`);
    }

    const token = String(json.token);
    const expiresAt = Date.now() + 8 * 24 * 60 * 60 * 1000;
    // Shiprocket tokens remain valid for 10 days; cache in memory and encrypted in DB for 8 days
    this.tokenCache.set(key, { token, expiresAt });

    try {
      const integ = await this.prisma.integration.findUnique({
        where: { code: 'SHIPROCKET' },
        select: { id: true, config: true },
      });
      if (integ) {
        const prevCfg = (integ.config as Record<string, any> | null) || {};
        await this.prisma.integration.update({
          where: { id: integ.id },
          data: {
            config: {
              ...prevCfg,
              cachedTokenHash: key,
              cachedTokenEncrypted: this.crypto.encryptSecret(token),
              cachedTokenExpiresAt: expiresAt,
            },
          },
        });
      }
    } catch {
      // Non-fatal: in-memory token still valid
    }

    return token;
  }

  async testConnectionWithCreds(
    creds: Pick<ShiprocketCredentials, 'email' | 'password'>,
  ): Promise<{ pickupLocations: { name: string; pinCode?: string }[] }> {
    let token = await this.authenticate(creds, false);
    let res = await fetch(`${this.baseUrl}/settings/company/pickup`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    if (res.status === 401) {
      token = await this.authenticate(creds, true);
      res = await fetch(`${this.baseUrl}/settings/company/pickup`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
    }
    const json: any = await res.json().catch(() => null);
    if (!res.ok) {
      throw new BadRequestException(
        json?.message || `Shiprocket pickup check failed (HTTP ${res.status})`,
      );
    }

    const rawAddrs: any[] = json?.data?.shipping_address || [];
    const pickupLocations = rawAddrs.map((a) => ({
      name: String(a.pickup_location || 'Primary'),
      pinCode: a.pin_code ? String(a.pin_code) : undefined,
    }));

    return { pickupLocations };
  }

  async apiCall<T = any>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH',
    path: string,
    creds: ShiprocketCredentials,
    body?: Record<string, any>,
    retryAuth = true,
  ): Promise<T> {
    const token = await this.authenticate(creds);
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (res.status === 401 && retryAuth) {
      this.tokenCache.delete(this.credCacheKey(creds));
      return this.apiCall<T>(method, path, creds, body, false);
    }

    const json: any = await res.json().catch(() => null);
    if (!res.ok) {
      const errDetail =
        json?.message ||
        (json?.errors ? Object.values(json.errors).flat().join(', ') : '') ||
        `Shiprocket API error (HTTP ${res.status})`;
      throw new BadRequestException(`Shiprocket API error: ${errDetail}`);
    }

    return json as T;
  }

  async checkServiceability(
    creds: ShiprocketCredentials,
    params: { pickupPostcode: string; deliveryPostcode: string; weightKg?: number },
  ) {
    const weight = Math.max(0.1, Number(params.weightKg || 0.5));
    // Strictly cod=0 because Tisuka is 100% Prepaid Only
    const qs = new URLSearchParams({
      pickup_postcode: params.pickupPostcode.trim(),
      delivery_postcode: params.deliveryPostcode.trim(),
      weight: String(weight),
      cod: '0',
    });

    const json = await this.apiCall<any>(
      'GET',
      `/courier/serviceability?${qs.toString()}`,
      creds,
    );

    const companies: any[] = json?.data?.available_courier_companies || [];
    return companies
      .map((c) => ({
        courierCompanyId: Number(c.courier_company_id),
        courierName: String(c.courier_name || 'Shiprocket Courier'),
        rate: Number(c.rate || c.freight_charge || 0),
        estimatedDeliveryDays: String(c.estimated_delivery_days || ''),
        etd: String(c.etd || ''),
        rating: Number(c.rating || 0),
        isSurface: String(c.is_surface || '0') === '1',
      }))
      .sort((a, b) => a.rate - b.rate);
  }

  async createAdhocOrder(creds: ShiprocketCredentials, payload: Record<string, any>) {
    return this.apiCall<{
      order_id: number;
      shipment_id: number;
      status?: string;
      status_code?: number;
      awb_code?: string;
      courier_company_id?: number;
      courier_name?: string;
    }>('POST', '/orders/create/adhoc', creds, {
      ...payload,
      payment_method: 'Prepaid', // Enforce 100% Prepaid Only
    });
  }

  async assignAwb(
    creds: ShiprocketCredentials,
    externalShipmentId: number | string,
    courierId?: number,
  ) {
    const res = await this.apiCall<any>('POST', '/courier/assign/awb', creds, {
      shipment_id: Number(externalShipmentId),
      ...(courierId ? { courier_id: Number(courierId) } : {}),
    });

    const dataObj = res?.response?.data || res?.data || res;
    const assigned = Number(res?.awb_assign_status ?? 1) === 1 && Boolean(dataObj?.awb_code);

    return {
      assigned,
      awbCode: dataObj?.awb_code ? String(dataObj.awb_code) : null,
      courierCompanyId: dataObj?.courier_company_id ? Number(dataObj.courier_company_id) : null,
      courierName: dataObj?.courier_name ? String(dataObj.courier_name) : null,
      message: res?.response?.data?.awb_assign_error || res?.message || null,
      raw: res,
    };
  }

  async generateLabel(creds: ShiprocketCredentials, externalShipmentId: number | string) {
    const res = await this.apiCall<any>('POST', '/courier/generate/label', creds, {
      shipment_id: [Number(externalShipmentId)],
    });
    return {
      labelCreated: Number(res?.label_created ?? 1) === 1,
      labelUrl: res?.label_url ? String(res.label_url) : null,
      raw: res,
    };
  }

  async generateManifest(creds: ShiprocketCredentials, externalShipmentIds: Array<number | string>) {
    const res = await this.apiCall<any>('POST', '/manifests/generate', creds, {
      shipment_id: externalShipmentIds.map((id) => Number(id)),
    });
    return {
      manifestUrl: res?.manifest_url ? String(res.manifest_url) : null,
      raw: res,
    };
  }

  async schedulePickup(creds: ShiprocketCredentials, externalShipmentId: number | string) {
    const res = await this.apiCall<any>('POST', '/courier/generate/pickup', creds, {
      shipment_id: [Number(externalShipmentId)],
    });
    const resp = res?.response || res;
    return {
      pickupStatus: Number(res?.pickup_status ?? 1) === 1,
      pickupScheduledDate: resp?.pickup_scheduled_date ? String(resp.pickup_scheduled_date) : null,
      pickupTokenNumber: resp?.pickup_token_number ? String(resp.pickup_token_number) : null,
      message: resp?.data || res?.message || 'Pickup scheduled',
      raw: res,
    };
  }

  async trackShipment(
    creds: ShiprocketCredentials,
    opts: { awb?: string | null; externalShipmentId?: string | null },
  ) {
    const path = opts.awb && !opts.awb.startsWith('SR-ORD-')
      ? `/courier/track/awb/${encodeURIComponent(opts.awb)}`
      : `/courier/track/shipment/${encodeURIComponent(opts.externalShipmentId || '')}`;

    const res = await this.apiCall<any>('GET', path, creds);
    const trackingData = res?.tracking_data || res?.[0]?.tracking_data || res;
    const shipmentTrack = Array.isArray(trackingData?.shipment_track)
      ? trackingData.shipment_track[0]
      : null;
    const activities: any[] = Array.isArray(trackingData?.shipment_track_activities)
      ? trackingData.shipment_track_activities
      : [];

    const rawStatus = String(
      shipmentTrack?.current_status || trackingData?.track_status_text || 'IN_TRANSIT',
    );

    return {
      canonicalStatus: this.mapShiprocketStatus(rawStatus),
      rawStatus,
      etd: trackingData?.etd ? String(trackingData.etd) : null,
      scans: activities.map((a) => ({
        status: this.mapShiprocketStatus(String(a['sr-status-label'] || a.status || a.activity || '')),
        location: String(a.location || ''),
        description: String(a.activity || a['sr-status-label'] || rawStatus),
        occurredAt: a.date ? new Date(a.date) : new Date(),
      })),
    };
  }

  async cancelOrders(creds: ShiprocketCredentials, externalOrderIds: Array<number | string>) {
    return this.apiCall<any>('POST', '/orders/cancel', creds, {
      ids: externalOrderIds.map((id) => Number(id)),
    });
  }

  mapShiprocketStatus(rawStatus: string): string {
    const upper = (rawStatus || '').trim().toUpperCase();
    if (!upper) return 'IN_TRANSIT';
    if (upper.includes('DELIVERED') && !upper.includes('UNDELIVERED') && !upper.includes('RTO')) {
      return 'DELIVERED';
    }
    if (upper.includes('OUT FOR DELIVERY') || upper === 'OFD') {
      return 'OUT_FOR_DELIVERY';
    }
    if (upper.includes('RTO')) {
      return 'RTO';
    }
    if (upper.includes('PICKED UP') || upper === 'PICKUP GENERATED' || upper === 'SHIPPED') {
      return 'PICKED_UP';
    }
    if (upper.includes('CANCEL')) {
      return 'CANCELLED';
    }
    if (upper.includes('UNDELIVERED') || upper.includes('NDR') || upper.includes('EXCEPTION') || upper.includes('FAILED')) {
      return 'EXCEPTION';
    }
    if (upper.includes('AWB') || upper.includes('LABEL') || upper.includes('NEW')) {
      return 'LABEL_CREATED';
    }
    return 'IN_TRANSIT';
  }
}
