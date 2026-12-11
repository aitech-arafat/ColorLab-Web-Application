import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { executeStatement, executeWithConnection, queryRows, type SqlParam } from '../../config/database.js';
import type {
  CustomerAddressView,
  DeliveryMethodOption,
  DeliveryZoneOption,
  PaymentMethodOption,
} from './checkout.types.js';
import type { AdvancePolicyCandidate } from './checkout.calculator.js';

export class CheckoutRepository {
  async isGuestCheckoutEnabled(): Promise<boolean> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT is_enabled FROM feature_flags WHERE flag_key = 'guest_checkout_enabled' LIMIT 1`,
    );
    return rows[0] ? Boolean(rows[0].is_enabled) : false;
  }

  async getDefaultAdvanceSetting(): Promise<{
    advanceType: 'none' | 'fixed' | 'percentage' | 'full';
    advanceValue: number;
  }> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT setting_key, setting_value FROM settings
       WHERE setting_key IN ('default_advance_payment_type', 'default_advance_payment_value')`,
    );
    let advanceType: 'none' | 'fixed' | 'percentage' | 'full' = 'none';
    let advanceValue = 0;
    for (const r of rows) {
      if (r.setting_key === 'default_advance_payment_type') {
        const val = String(r.setting_value);
        if (val === 'none' || val === 'fixed' || val === 'percentage' || val === 'full') {
          advanceType = val;
        }
      } else if (r.setting_key === 'default_advance_payment_value') {
        advanceValue = Number(r.setting_value) || 0;
      }
    }
    return { advanceType, advanceValue };
  }

  async listDeliveryMethods(): Promise<DeliveryMethodOption[]> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM delivery_methods WHERE is_active = 1 ORDER BY id ASC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      code: String(r.code),
      nameEn: String(r.name_en),
      nameBn: String(r.name_bn),
      methodType: r.method_type,
    }));
  }

  async listDeliveryZones(): Promise<DeliveryZoneOption[]> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM delivery_zones WHERE is_active = 1 ORDER BY base_charge ASC, id ASC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      zoneCode: String(r.zone_code),
      nameEn: String(r.name_en),
      nameBn: String(r.name_bn),
      baseCharge: Number(r.base_charge ?? 0),
      estimatedDays: r.estimated_days ? String(r.estimated_days) : null,
    }));
  }

  async listPaymentMethods(): Promise<PaymentMethodOption[]> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM payment_methods WHERE is_active = 1 ORDER BY sort_order ASC, id ASC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      methodKey: String(r.method_key),
      nameEn: String(r.name_en),
      nameBn: String(r.name_bn),
      methodType: r.method_type,
      instructionsEn: r.instructions_en ? String(r.instructions_en) : null,
      instructionsBn: r.instructions_bn ? String(r.instructions_bn) : null,
      requiresManualVerification: Boolean(r.requires_manual_verification),
    }));
  }

  async listActiveAdvancePolicies(): Promise<AdvancePolicyCandidate[]> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM advance_payment_policies WHERE is_active = 1 ORDER BY priority ASC`,
    );
    return rows.map((p) => ({
      id: Number(p.id),
      policyName: String(p.policy_name),
      productId: p.product_id ? Number(p.product_id) : null,
      categoryId: p.category_id ? Number(p.category_id) : null,
      customerGroupId: p.customer_group_id ? Number(p.customer_group_id) : null,
      advanceType: p.advance_type,
      advanceValue: Number(p.advance_value ?? 0),
      minOrderAmount: p.min_order_amount !== null ? Number(p.min_order_amount) : null,
      priority: Number(p.priority ?? 100),
    }));
  }

  async listCustomerAddresses(customerId: number): Promise<CustomerAddressView[]> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT * FROM customer_addresses WHERE customer_id = ?
       ORDER BY is_default_delivery DESC, is_default DESC, id DESC`,
      [customerId],
    );
    return rows.map((r) => this.mapAddressRow(r));
  }

  async findCustomerAddressById(id: number, customerId: number, conn?: PoolConnection) {
    const sql = `SELECT * FROM customer_addresses WHERE id = ? AND customer_id = ? LIMIT 1`;
    const rows = conn
      ? (await conn.execute<RowDataPacket[]>(sql, [id, customerId]))[0]
      : await queryRows<RowDataPacket[]>(sql, [id, customerId]);
    return rows[0] ? this.mapAddressRow(rows[0]) : null;
  }

  async createCustomerAddress(
    customerId: number,
    input: {
      addressType: 'billing' | 'shipping' | 'both';
      label: string;
      recipientName: string;
      recipientPhone: string;
      alternativePhone?: string | null;
      companyName?: string | null;
      addressLine1: string;
      addressLine2?: string | null;
      division?: string | null;
      district: string;
      upazilaThana?: string | null;
      postalCode?: string | null;
      deliveryInstructions?: string | null;
      isDefaultBilling?: boolean;
      isDefaultDelivery?: boolean;
    },
    conn?: PoolConnection,
  ): Promise<number> {
    const run = async (c?: PoolConnection) => {
      const exec = c
        ? (sql: string, args: SqlParam[]) => executeWithConnection(c, sql, args)
        : (sql: string, args: SqlParam[]) => executeStatement(sql, args);

      if (input.isDefaultDelivery) {
        await exec(
          `UPDATE customer_addresses SET is_default_delivery = 0, is_default = 0 WHERE customer_id = ?`,
          [customerId],
        );
      }
      if (input.isDefaultBilling) {
        await exec(`UPDATE customer_addresses SET is_default_billing = 0 WHERE customer_id = ?`, [
          customerId,
        ]);
      }

      const res = await exec(
        `INSERT INTO customer_addresses (
          customer_id, address_type, label, recipient_name, recipient_phone,
          company_name, alternative_phone, address_line_1, address_line_2,
          division, area_thana, upazila_thana, district, postal_code,
          country, delivery_instructions, is_default, is_default_billing, is_default_delivery
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Bangladesh', ?, ?, ?, ?)`,
        [
          customerId,
          input.addressType,
          input.label,
          input.recipientName,
          input.recipientPhone,
          input.companyName ?? null,
          input.alternativePhone ?? null,
          input.addressLine1,
          input.addressLine2 ?? null,
          input.division ?? null,
          input.upazilaThana ?? null,
          input.upazilaThana ?? null,
          input.district,
          input.postalCode ?? null,
          input.deliveryInstructions ?? null,
          input.isDefaultDelivery ? 1 : 0,
          input.isDefaultBilling ? 1 : 0,
          input.isDefaultDelivery ? 1 : 0,
        ],
      );
      return Number(res.insertId);
    };

    return run(conn);
  }

  async updateCustomerAddress(
    id: number,
    customerId: number,
    patch: Partial<{
      addressType: 'billing' | 'shipping' | 'both';
      label: string;
      recipientName: string;
      recipientPhone: string;
      alternativePhone: string | null;
      companyName: string | null;
      addressLine1: string;
      addressLine2: string | null;
      division: string | null;
      district: string;
      upazilaThana: string | null;
      postalCode: string | null;
      deliveryInstructions: string | null;
      isDefaultBilling: boolean;
      isDefaultDelivery: boolean;
    }>,
  ) {
    if (patch.isDefaultDelivery) {
      await executeStatement(
        `UPDATE customer_addresses SET is_default_delivery = 0, is_default = 0 WHERE customer_id = ?`,
        [customerId],
      );
    }
    if (patch.isDefaultBilling) {
      await executeStatement(
        `UPDATE customer_addresses SET is_default_billing = 0 WHERE customer_id = ?`,
        [customerId],
      );
    }

    const sets: string[] = [];
    const args: SqlParam[] = [];

    if (patch.addressType !== undefined) {
      sets.push('address_type = ?');
      args.push(patch.addressType);
    }
    if (patch.label !== undefined) {
      sets.push('label = ?');
      args.push(patch.label);
    }
    if (patch.recipientName !== undefined) {
      sets.push('recipient_name = ?');
      args.push(patch.recipientName);
    }
    if (patch.recipientPhone !== undefined) {
      sets.push('recipient_phone = ?');
      args.push(patch.recipientPhone);
    }
    if (patch.companyName !== undefined) {
      sets.push('company_name = ?');
      args.push(patch.companyName);
    }
    if (patch.alternativePhone !== undefined) {
      sets.push('alternative_phone = ?');
      args.push(patch.alternativePhone);
    }
    if (patch.addressLine1 !== undefined) {
      sets.push('address_line_1 = ?');
      args.push(patch.addressLine1);
    }
    if (patch.addressLine2 !== undefined) {
      sets.push('address_line_2 = ?');
      args.push(patch.addressLine2);
    }
    if (patch.division !== undefined) {
      sets.push('division = ?');
      args.push(patch.division);
    }
    if (patch.district !== undefined) {
      sets.push('district = ?');
      args.push(patch.district);
    }
    if (patch.upazilaThana !== undefined) {
      sets.push('upazila_thana = ?, area_thana = ?');
      args.push(patch.upazilaThana, patch.upazilaThana);
    }
    if (patch.postalCode !== undefined) {
      sets.push('postal_code = ?');
      args.push(patch.postalCode);
    }
    if (patch.deliveryInstructions !== undefined) {
      sets.push('delivery_instructions = ?');
      args.push(patch.deliveryInstructions);
    }
    if (patch.isDefaultBilling !== undefined) {
      sets.push('is_default_billing = ?');
      args.push(patch.isDefaultBilling ? 1 : 0);
    }
    if (patch.isDefaultDelivery !== undefined) {
      sets.push('is_default_delivery = ?, is_default = ?');
      args.push(patch.isDefaultDelivery ? 1 : 0, patch.isDefaultDelivery ? 1 : 0);
    }

    if (sets.length === 0) return;
    args.push(id, customerId);
    await executeStatement(
      `UPDATE customer_addresses SET ${sets.join(', ')} WHERE id = ? AND customer_id = ?`,
      args,
    );
  }

  async deleteCustomerAddress(id: number, customerId: number): Promise<boolean> {
    const res = await executeStatement(
      `DELETE FROM customer_addresses WHERE id = ? AND customer_id = ?`,
      [id, customerId],
    );
    return res.affectedRows > 0;
  }

  private mapAddressRow(r: RowDataPacket): CustomerAddressView {
    return {
      id: Number(r.id),
      customerId: Number(r.customer_id),
      addressType: r.address_type,
      label: String(r.label),
      recipientName: String(r.recipient_name),
      recipientPhone: String(r.recipient_phone),
      alternativePhone: r.alternative_phone ? String(r.alternative_phone) : null,
      companyName: r.company_name ? String(r.company_name) : null,
      addressLine1: String(r.address_line_1),
      addressLine2: r.address_line_2 ? String(r.address_line_2) : null,
      division: r.division ? String(r.division) : null,
      district: String(r.district),
      upazilaThana: r.upazila_thana ? String(r.upazila_thana) : null,
      areaThana: r.area_thana ? String(r.area_thana) : null,
      postalCode: r.postal_code ? String(r.postal_code) : null,
      country: String(r.country ?? 'Bangladesh'),
      deliveryInstructions: r.delivery_instructions ? String(r.delivery_instructions) : null,
      isDefault: Boolean(r.is_default),
      isDefaultBilling: Boolean(r.is_default_billing),
      isDefaultDelivery: Boolean(r.is_default_delivery),
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }
}

export const checkoutRepository = new CheckoutRepository();
