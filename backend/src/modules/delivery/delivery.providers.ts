import { AppError } from '../../errors/AppError.js';

export interface CourierServiceabilityResult {
  supported: boolean;
  serviceable: boolean | null;
  reason: string;
}

export interface CourierBookingRequest {
  idempotencyKey: string;
  shipmentNumber: string;
  recipientName: string;
  recipientPhone: string;
  address: string;
  district: string;
  weightKg: number | null;
  codAmount: number;
  note?: string | null;
}

export interface CourierBookingResult {
  externalBookingId: string;
  consignmentNumber: string;
  trackingNumber: string;
  rawResponse: Record<string, unknown>;
}

export interface CourierProviderAdapter {
  readonly providerCode: string;
  readonly isAutomatedSupported: boolean;
  checkServiceability(district: string): Promise<CourierServiceabilityResult>;
  getRateQuote(params: { district: string; weightKg: number; codAmount: number }): Promise<{
    available: boolean;
    rateAmount: number | null;
    reason: string;
  }>;
  createBooking(req: CourierBookingRequest): Promise<CourierBookingResult>;
  cancelBooking(externalBookingId: string): Promise<{ cancelled: boolean; reason: string }>;
  fetchTrackingStatus(trackingNumber: string): Promise<{
    status: string | null;
    events: Array<{ eventId: string; status: string; note: string; at: string }>;
  }>;
}

/**
 * Honest manual/unconfigured courier adapter.
 * Never fabricates API bookings, tracking events, or serviceability claims.
 */
export class ManualCourierAdapter implements CourierProviderAdapter {
  readonly isAutomatedSupported = false;

  constructor(public readonly providerCode: string) {}

  async checkServiceability(): Promise<CourierServiceabilityResult> {
    return {
      supported: false,
      serviceable: null,
      reason: `Automated API serviceability check is not configured for "${this.providerCode}". Verify coverage manually.`,
    };
  }

  async getRateQuote() {
    return {
      available: false,
      rateAmount: null,
      reason: `Automated rate quotation is not configured for "${this.providerCode}". Enter manual courier quote.`,
    };
  }

  async createBooking(): Promise<CourierBookingResult> {
    throw new AppError(
      `Automatic booking is disabled for "${this.providerCode}" because official merchant API credentials are not configured. Use manual courier booking instead.`,
      422,
      'COURIER_API_NOT_CONFIGURED',
    );
  }

  async cancelBooking(): Promise<{ cancelled: boolean; reason: string }> {
    return {
      cancelled: false,
      reason: `Manual cancellation required directly with "${this.providerCode}".`,
    };
  }

  async fetchTrackingStatus(): Promise<{
    status: string | null;
    events: Array<{ eventId: string; status: string; note: string; at: string }>;
  }> {
    throw new AppError(
      `Live tracking synchronization is not configured for "${this.providerCode}". Update tracking status manually.`,
      422,
      'COURIER_TRACKING_API_NOT_CONFIGURED',
    );
  }
}

export function getCourierProviderAdapter(
  providerCode: string,
  integrationMode: 'manual' | 'api',
  credentialsStatus: 'unconfigured' | 'configured',
): CourierProviderAdapter {
  // Until official merchant API credentials and verified endpoints are supplied,
  // every provider safely resolves to ManualCourierAdapter without fake responses.
  if (integrationMode !== 'api' || credentialsStatus !== 'configured') {
    return new ManualCourierAdapter(providerCode);
  }
  return new ManualCourierAdapter(providerCode);
}
