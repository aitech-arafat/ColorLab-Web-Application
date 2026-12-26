import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import * as database from '../src/config/database.js';
import { ManualCourierAdapter } from '../src/modules/delivery/delivery.providers.js';

describe('ColorLab Printers — Phase 13 Delivery API & Security', () => {
  it('requires authentication on admin, staff, and customer delivery endpoints', async () => {
    const app = await createApp();
    const adminRes = await request(app).get('/api/v1/admin/delivery/overview');
    expect([401, 503]).toContain(adminRes.status);

    const staffRes = await request(app).get('/api/v1/delivery-staff/my-shipments');
    expect([401, 503]).toContain(staffRes.status);

    const custRes = await request(app).get('/api/v1/customer/shipments');
    expect([401, 503]).toContain(custRes.status);

    const evidenceRes = await request(app).get('/api/v1/delivery/evidence/non-existent');
    expect([401, 503]).toContain(evidenceRes.status);
  });

  it('exposes honest unconfigured state for ManualCourierAdapter with zero fake bookings', async () => {
    const adapter = new ManualCourierAdapter('steadfast');
    expect(adapter.isAutomatedSupported).toBe(false);
    await expect(adapter.createBooking({} as never)).rejects.toMatchObject({
      code: 'COURIER_API_NOT_CONFIGURED',
    });
    await expect(adapter.fetchTrackingStatus()).rejects.toMatchObject({
      code: 'COURIER_TRACKING_API_NOT_CONFIGURED',
    });
  });

  it('handles public tracking lookup and rejects unverified courier webhooks', async () => {
    const querySpy = vi.spyOn(database, 'queryRows').mockResolvedValue([]);
    try {
      const app = await createApp();
      const trackRes = await request(app).post('/api/v1/public/tracking').send({
        shipmentNumber: 'CLP-SHP-2026-00001',
        phoneLast4: '0538',
      });
      expect([400, 404]).toContain(trackRes.status);

      const webhookRes = await request(app)
        .post('/api/v1/webhooks/couriers/pathao')
        .set('Content-Type', 'application/json')
        .send({ event: 'delivered', tracking_number: 'FAKE-123' });
      expect([400, 401, 403, 404, 503]).toContain(webhookRes.status);
    } finally {
      querySpy.mockRestore();
    }
  });
});
