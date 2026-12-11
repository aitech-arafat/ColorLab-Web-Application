import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import type { RowDataPacket } from 'mysql2/promise';
import { Decimal } from 'decimal.js';
import { queryRows, withTransaction } from '../../config/database.js';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { normalizeBangladeshPhone, sanitizePlainText } from '../../utils/sanitizeText.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { artworkService } from '../artwork/artwork.service.js';
import { buildCanonicalSpecHash, calculateCheckoutTotals } from '../checkout/checkout.calculator.js';
import { checkoutRepository } from '../checkout/checkout.repository.js';
import { ordersRepository } from '../orders/orders.repository.js';
import { ordersService } from '../orders/orders.service.js';
import type { CreateOrderItemTxInput } from '../orders/orders.types.js';
import { calculateDynamicPrice } from '../pricing/pricing.engine.js';
import { pricingRepository } from '../pricing/pricing.repository.js';
import { buildQuotationDocumentHtml } from './quotations.document.js';
import { quotationsRepository } from './quotations.repository.js';
import { resolveSafeQuoteFilePath, savePrivateQuoteAttachment } from './quotations.storage.js';
import type { QuotationDetailView } from './quotations.types.js';
import { canQuoteTransition, isQuotationExpired, type QuotationStatus } from './quotations.workflow.js';

function signUploadToken(quoteId: number): string {
  const exp = Date.now() + 30 * 60 * 1000;
  const payload = `${quoteId}.${exp}`;
  const sig = crypto.createHmac('sha256', env.SESSION_SECRET).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyQuoteUploadToken(quoteId: number, token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [tid, expStr, sig] = parts;
  if (Number(tid) !== quoteId) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const expected = crypto
    .createHmac('sha256', env.SESSION_SECRET)
    .update(`${tid}.${expStr}`)
    .digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

export class QuotationsService {
  private async resolveCustomerIdForAuth(auth: AuthContextData): Promise<number> {
    const existing = await ordersRepository.findCustomerByUserId(auth.user.id);
    if (existing) return Number(existing.id);

    return withTransaction(async (conn) =>
      ordersRepository.ensureCustomerRecord(
        {
          userId: auth.user.id,
          displayName: auth.user.fullName,
          phone: auth.user.phone || '01000000000',
          email: auth.user.email,
        },
        conn,
      ),
    );
  }

  async submitPublicQuotation(
    auth: AuthContextData | undefined,
    input: {
      contactName: string;
      contactPhone: string;
      contactEmail?: string | null;
      companyName?: string | null;
      categoryId?: number | null;
      productId?: number | null;
      itemTitle: string;
      quantity: number;
      width?: number | null;
      height?: number | null;
      dimensionUnit?: string;
      paperStock?: string | null;
      finishingSummary?: string | null;
      deliveryLocation?: string | null;
      expectedTimeline?: string | null;
      notes?: string | null;
      specifications?: Record<string, unknown>;
    },
  ) {
    const normalizedPhone = normalizeBangladeshPhone(input.contactPhone);

    const created = await withTransaction(async (conn) => {
      let customerId: number | null = null;
      if (auth) {
        const cust = await ordersRepository.findCustomerByUserId(auth.user.id, conn);
        customerId = cust
          ? Number(cust.id)
          : await ordersRepository.ensureCustomerRecord(
              {
                userId: auth.user.id,
                displayName: auth.user.fullName,
                phone: normalizedPhone,
                email: auth.user.email,
                companyName: input.companyName ?? null,
              },
              conn,
            );
      }

      let productSku: string | null = null;
      if (input.productId) {
        const [pRows] = await conn.execute<RowDataPacket[]>(
          `SELECT sku FROM products WHERE id = ? LIMIT 1`,
          [input.productId],
        );
        productSku = pRows[0]?.sku ? String(pRows[0].sku) : null;
      }

      const combinedNotes = [
        input.paperStock ? `Paper/Material: ${input.paperStock}` : null,
        input.finishingSummary ? `Finishing: ${input.finishingSummary}` : null,
        input.deliveryLocation ? `Delivery Location: ${input.deliveryLocation}` : null,
        input.expectedTimeline ? `Expected Timeline: ${input.expectedTimeline}` : null,
        input.notes ? sanitizePlainText(input.notes, 2000) : null,
      ]
        .filter(Boolean)
        .join('\n');

      const res = await quotationsRepository.createQuoteTx(conn, {
        customerId,
        contactName: sanitizePlainText(input.contactName, 150) || input.contactName,
        contactPhone: normalizedPhone,
        contactEmail: input.contactEmail || null,
        companyName: sanitizePlainText(input.companyName, 191),
        categoryId: input.categoryId ?? null,
        productId: input.productId ?? null,
        status: 'requested',
        validUntil: null,
        subtotalAmount: 0,
        discountAmount: 0,
        deliveryCharge: 0,
        taxAmount: 0,
        totalAmount: 0,
        requiredAdvanceAmount: 0,
        paymentTerms: null,
        termsText: null,
        notes: combinedNotes || null,
        assignedTo: null,
        createdBy: auth?.user.id ?? null,
        items: [
          {
            productId: input.productId ?? null,
            skuSnapshot: productSku,
            itemTitle: sanitizePlainText(input.itemTitle, 180) || input.itemTitle,
            quantity: input.quantity,
            widthInch: input.width ?? null,
            heightInch: input.height ?? null,
            pricingMethod: 'manual_quote',
            specSnapshot: {
              dimensionUnit: input.dimensionUnit ?? 'in',
              paperStock: input.paperStock ?? null,
              finishingSummary: input.finishingSummary ?? null,
              specifications: input.specifications ?? {},
            },
            pricingSnapshot: [],
            internalCostSnapshot: null,
            unitPrice: 0,
            discountAmount: 0,
            taxAmount: 0,
            lineTotal: 0,
            isManualOverride: false,
            notes: combinedNotes || null,
          },
        ],
        changeSummary: 'Initial customer quotation request submitted.',
      });

      if (auth) {
        await conn
          .execute(
            `INSERT INTO notifications (
              recipient_user_id, event_key, title_en, title_bn, body_en, body_bn, reference_type, reference_id
            ) VALUES (?, 'quotation_requested', ?, ?, ?, ?, 'custom_quote', ?)`,
            [
              auth.user.id,
              `Quotation Request ${res.quoteNumber} Received`,
              `কোটেশন অনুরোধ ${res.quoteNumber} গ্রহণ করা হয়েছে`,
              `We have received your custom quote request ${res.quoteNumber}. Our estimation team will prepare a formal quotation shortly.`,
              `আপনার কাস্টম কোটেশন অনুরোধ ${res.quoteNumber} গ্রহণ করা হয়েছে। আমাদের টিম শীঘ্রই আনুষ্ঠানিক মূল্য প্রস্তাব পাঠাবে।`,
              res.quoteId,
            ],
          )
          .catch(() => undefined);
      }

      return res;
    });

    return {
      quoteId: created.quoteId,
      quoteNumber: created.quoteNumber,
      uploadToken: signUploadToken(created.quoteId),
    };
  }

  async uploadAttachment(params: {
    auth?: AuthContextData;
    uploadToken?: string;
    quoteId: number;
    file: { originalname: string; buffer: Buffer };
  }) {
    const qRows = await queryRows<RowDataPacket[]>(
      `SELECT id, customer_id FROM custom_quotes WHERE id = ? LIMIT 1`,
      [params.quoteId],
    );
    const quote = qRows[0];
    if (!quote) {
      throw new AppError('Quotation not found.', 404, 'QUOTATION_NOT_FOUND');
    }

    let authorized = false;
    if (params.uploadToken && verifyQuoteUploadToken(params.quoteId, params.uploadToken)) {
      authorized = true;
    } else if (params.auth) {
      const isStaff =
        params.auth.roles.includes('super_admin') ||
        params.auth.permissions.includes('quotations.edit') ||
        params.auth.permissions.includes('quotations.view_all');
      if (isStaff) {
        authorized = true;
      } else if (quote.customer_id) {
        const cust = await ordersRepository.findCustomerByUserId(params.auth.user.id);
        if (cust && Number(cust.id) === Number(quote.customer_id)) {
          authorized = true;
        }
      }
    }

    if (!authorized) {
      throw new AppError(
        'You are not authorized to attach files to this quotation.',
        403,
        'FORBIDDEN_QUOTE_ATTACHMENT',
      );
    }

    const stored = await savePrivateQuoteAttachment({
      quoteId: params.quoteId,
      originalName: params.file.originalname,
      buffer: params.file.buffer,
    });

    await queryRows(
      `INSERT INTO custom_quote_attachments (
        quote_id, original_filename, stored_filename, relative_path,
        mime_type, file_size_bytes, sha256_hash, uploaded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        params.quoteId,
        sanitizePlainText(params.file.originalname, 255) || 'attachment',
        stored.storedFilename,
        stored.relativePath,
        stored.mimeType,
        stored.fileSizeBytes,
        stored.sha256Hash,
        params.auth?.user.id ?? null,
      ],
    );

    return {
      quoteId: params.quoteId,
      originalFilename: params.file.originalname,
      mimeType: stored.mimeType,
      fileSizeBytes: stored.fileSizeBytes,
    };
  }

  async downloadAttachment(auth: AuthContextData, attachmentId: number) {
    const att = await quotationsRepository.findAttachmentById(attachmentId);
    if (!att) {
      throw new AppError('Attachment not found.', 404, 'ATTACHMENT_NOT_FOUND');
    }

    const isStaff =
      auth.roles.includes('super_admin') ||
      auth.permissions.includes('quotations.view_all');
    if (!isStaff) {
      const customerId = await this.resolveCustomerIdForAuth(auth);
      if (Number(att.customer_id) !== customerId) {
        throw new AppError('You do not have access to this quotation attachment.', 403, 'FORBIDDEN');
      }
    }

    const absPath = resolveSafeQuoteFilePath(String(att.relative_path));
    const buffer = await fs.readFile(absPath).catch(() => null);
    if (!buffer) {
      throw new AppError('Stored attachment file could not be found on server.', 404, 'FILE_MISSING');
    }

    return {
      buffer,
      mimeType: String(att.mime_type),
      originalFilename: String(att.original_filename),
    };
  }

  async listCustomerQuotations(
    auth: AuthContextData,
    query: { status?: string; q?: string; page: number; limit: number },
  ) {
    const customerId = await this.resolveCustomerIdForAuth(auth);
    return quotationsRepository.listQuotations({ customerId, ...query });
  }

  async getCustomerQuotation(
    auth: AuthContextData,
    idOrNumber: string | number,
  ): Promise<QuotationDetailView> {
    const customerId = await this.resolveCustomerIdForAuth(auth);
    const detail = await quotationsRepository.getDetail({
      idOrNumber,
      customerId,
      includeInternalCosts: false,
    });
    if (!detail) {
      throw new AppError('Quotation not found.', 404, 'QUOTATION_NOT_FOUND');
    }
    return detail;
  }

  async getCustomerQuotationDocument(
    auth: AuthContextData,
    idOrNumber: string | number,
    lang: 'en' | 'bn',
  ) {
    const detail = await this.getCustomerQuotation(auth, idOrNumber);
    return buildQuotationDocumentHtml(detail, lang);
  }

  async customerDecision(
    auth: AuthContextData,
    idOrNumber: string | number,
    input: { decision: 'accept' | 'reject' | 'request_revision'; note?: string | null },
  ) {
    const customerId = await this.resolveCustomerIdForAuth(auth);
    const detail = await this.getCustomerQuotation(auth, idOrNumber);

    await withTransaction(async (conn) => {
      const locked = await quotationsRepository.lockQuoteById(conn, detail.id);
      if (!locked || Number(locked.customer_id) !== customerId) {
        throw new AppError('Quotation not found.', 404, 'QUOTATION_NOT_FOUND');
      }
      if (locked.converted_order_id) {
        throw new AppError(
          'This quotation has already been converted into an order.',
          409,
          'QUOTATION_ALREADY_CONVERTED',
        );
      }

      const validUntil = locked.valid_until ? String(locked.valid_until).slice(0, 10) : null;
      if (input.decision === 'accept') {
        if (locked.status !== 'quoted') {
          throw new AppError(
            'Only published quotations in "quoted" state can be accepted.',
            422,
            'QUOTATION_NOT_QUOTED',
          );
        }
        if (isQuotationExpired(validUntil)) {
          await conn.execute(`UPDATE custom_quotes SET status = 'expired' WHERE id = ?`, [detail.id]);
          throw new AppError(
            'This quotation has expired. Please request a revision from our team.',
            422,
            'QUOTATION_EXPIRED',
          );
        }

        await conn.execute(
          `UPDATE custom_quotes
           SET status = 'accepted', accepted_at = NOW(), accepted_version = active_version_number,
               customer_decision_note = ?
           WHERE id = ?`,
          [sanitizePlainText(input.note, 500), detail.id],
        );
      } else if (input.decision === 'reject') {
        if (!canQuoteTransition(locked.status as QuotationStatus, 'rejected')) {
          throw new AppError('Cannot reject quotation in its current state.', 422, 'INVALID_TRANSITION');
        }
        await conn.execute(
          `UPDATE custom_quotes SET status = 'rejected', customer_decision_note = ? WHERE id = ?`,
          [sanitizePlainText(input.note, 500), detail.id],
        );
      } else {
        if (!['quoted', 'expired', 'rejected'].includes(String(locked.status))) {
          throw new AppError(
            'Revision can only be requested after a quotation is issued.',
            422,
            'INVALID_TRANSITION',
          );
        }
        await conn.execute(
          `UPDATE custom_quotes SET status = 'in_review', customer_decision_note = ? WHERE id = ?`,
          [sanitizePlainText(input.note, 500), detail.id],
        );
      }
    });

    return this.getCustomerQuotation(auth, detail.id);
  }

  async convertQuotationToOrder(
    params: {
      auth: AuthContextData;
      idOrNumber: string | number;
      isAdmin: boolean;
      body: {
        deliveryMethodId?: number | null;
        deliveryZoneId?: number | null;
        paymentMethodId?: number | null;
        shippingAddressId?: number | null;
        shippingAddress?: {
          recipientName: string;
          recipientPhone: string;
          addressLine1: string;
          addressLine2?: string | null;
          division?: string | null;
          district: string;
          upazilaThana?: string | null;
          postalCode?: string | null;
        };
        customerNotes?: string | null;
      };
      meta: { ipAddress: string; userAgent: string };
    },
  ) {
    const detail = params.isAdmin
      ? await this.getAdminQuotation(params.auth, params.idOrNumber)
      : await this.getCustomerQuotation(params.auth, params.idOrNumber);

    const methods = await checkoutRepository.listDeliveryMethods();
    const payments = await checkoutRepository.listPaymentMethods();

    const result = await withTransaction(async (conn) => {
      const locked = await quotationsRepository.lockQuoteById(conn, detail.id);
      if (!locked) {
        throw new AppError('Quotation not found.', 404, 'QUOTATION_NOT_FOUND');
      }
      if (locked.converted_order_id) {
        throw new AppError(
          'This quotation has already been converted into an order.',
          409,
          'QUOTATION_ALREADY_CONVERTED',
        );
      }
      if (locked.status !== 'accepted') {
        throw new AppError(
          'Quotation must be accepted before converting to an order.',
          422,
          'QUOTATION_NOT_ACCEPTED',
        );
      }

      const validUntil = locked.valid_until ? String(locked.valid_until).slice(0, 10) : null;
      if (isQuotationExpired(validUntil)) {
        await conn.execute(`UPDATE custom_quotes SET status = 'expired' WHERE id = ?`, [detail.id]);
        throw new AppError(
          'Accepted quotation validity has expired. Please refresh the quotation first.',
          422,
          'QUOTATION_EXPIRED',
        );
      }

      let customerId = locked.customer_id ? Number(locked.customer_id) : null;
      if (!customerId) {
        customerId = await ordersRepository.ensureCustomerRecord(
          {
            userId: null,
            displayName: String(locked.contact_name),
            phone: String(locked.contact_phone),
            email: locked.contact_email ? String(locked.contact_email) : null,
            companyName: locked.company_name ? String(locked.company_name) : null,
          },
          conn,
        );
      }

      const deliveryMethodId =
        params.body.deliveryMethodId ??
        (locked.delivery_method_id ? Number(locked.delivery_method_id) : methods[0]?.id ?? null);
      const deliveryZoneId =
        params.body.deliveryZoneId ??
        (locked.delivery_zone_id ? Number(locked.delivery_zone_id) : null);
      const paymentMethodId = params.body.paymentMethodId ?? payments[0]?.id ?? null;

      let shippingSnap = {
        recipientName: String(locked.contact_name),
        recipientPhone: String(locked.contact_phone),
        companyName: locked.company_name ? String(locked.company_name) : null,
        addressLine1: params.body.shippingAddress?.addressLine1 || 'Store Pickup / Address on File',
        addressLine2: params.body.shippingAddress?.addressLine2 ?? null,
        division: params.body.shippingAddress?.division ?? null,
        district: params.body.shippingAddress?.district || 'Cumilla',
        upazilaThana: params.body.shippingAddress?.upazilaThana ?? null,
        postalCode: params.body.shippingAddress?.postalCode ?? null,
        country: 'Bangladesh',
      };

      if (params.body.shippingAddressId) {
        const saved = await checkoutRepository.findCustomerAddressById(
          params.body.shippingAddressId,
          customerId,
          conn,
        );
        if (saved) {
          shippingSnap = {
            recipientName: saved.recipientName,
            recipientPhone: saved.recipientPhone,
            companyName: saved.companyName,
            addressLine1: saved.addressLine1,
            addressLine2: saved.addressLine2,
            division: saved.division,
            district: saved.district,
            upazilaThana: saved.upazilaThana,
            postalCode: saved.postalCode,
            country: saved.country,
          };
        }
      } else if (params.body.shippingAddress) {
        shippingSnap = {
          recipientName: params.body.shippingAddress.recipientName,
          recipientPhone: normalizeBangladeshPhone(params.body.shippingAddress.recipientPhone),
          companyName: locked.company_name ? String(locked.company_name) : null,
          addressLine1: params.body.shippingAddress.addressLine1,
          addressLine2: params.body.shippingAddress.addressLine2 ?? null,
          division: params.body.shippingAddress.division ?? null,
          district: params.body.shippingAddress.district,
          upazilaThana: params.body.shippingAddress.upazilaThana ?? null,
          postalCode: params.body.shippingAddress.postalCode ?? null,
          country: 'Bangladesh',
        };
      }

      const [qItemRows] = await conn.execute<RowDataPacket[]>(
        `SELECT qi.*, COALESCE(p.requires_artwork, 1) AS product_requires_artwork
         FROM custom_quote_items qi
         LEFT JOIN products p ON p.id = qi.product_id
         WHERE qi.quote_id = ?
         ORDER BY qi.id ASC`,
        [detail.id],
      );

      const [qAttachCountRows] = await conn.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM custom_quote_attachments WHERE quote_id = ?`,
        [detail.id],
      );
      const quoteHasAttachments = Number(qAttachCountRows[0]?.cnt ?? 0) > 0;

      const orderItems: CreateOrderItemTxInput[] = qItemRows.map((qi) => {
        const specSnap =
          typeof qi.spec_snapshot_json === 'string'
            ? JSON.parse(qi.spec_snapshot_json)
            : qi.spec_snapshot_json ?? {};
        const itemRequiresArtwork =
          Boolean(qi.product_requires_artwork) || quoteHasAttachments;

        return {
          productId: qi.product_id ? Number(qi.product_id) : null,
          productVariantId: qi.product_variant_id ? Number(qi.product_variant_id) : null,
          skuSnapshot: qi.sku_snapshot ? String(qi.sku_snapshot) : null,
          productNameEn: String(qi.item_title),
          productNameBn: String(qi.item_title),
          pricingMethod: String(qi.pricing_method ?? 'manual_quote'),
          pricingRuleVersion: null,
          quantity: Number(qi.quantity),
          widthInch: qi.width_inch !== null ? Number(qi.width_inch) : null,
          heightInch: qi.height_inch !== null ? Number(qi.height_inch) : null,
          specHash: buildCanonicalSpecHash({
            productId: qi.product_id ? Number(qi.product_id) : 0,
            selections: { quoteItemId: Number(qi.id), version: Number(locked.active_version_number) },
          }),
          unitPrice: Number(qi.unit_price),
          subtotalAmount: Number(
            new Decimal(qi.unit_price).times(qi.quantity).toDecimalPlaces(2).toFixed(2),
          ),
          discountAmount: Number(qi.discount_amount ?? 0),
          taxAmount: Number(qi.tax_amount ?? 0),
          lineTotal: Number(qi.line_total),
          specSnapshot: specSnap,
          pricingSnapshot:
            typeof qi.pricing_snapshot_json === 'string'
              ? JSON.parse(qi.pricing_snapshot_json)
              : qi.pricing_snapshot_json ?? [],
          internalCostSnapshot:
            typeof qi.internal_cost_snapshot_json === 'string'
              ? JSON.parse(qi.internal_cost_snapshot_json)
              : qi.internal_cost_snapshot_json ?? null,
          artworkRequirements: itemRequiresArtwork
            ? {
                requiresArtwork: true,
                workflowChoice: quoteHasAttachments ? 'customer_upload' : 'customer_upload',
                finishedWidthInch: qi.width_inch !== null ? Number(qi.width_inch) : null,
                finishedHeightInch: qi.height_inch !== null ? Number(qi.height_inch) : null,
              }
            : null,
          options: [],
        };
      });

      const requiresArtwork =
        quoteHasAttachments || orderItems.some((item) => Boolean(item.artworkRequirements));
      const initialOrderStatus =
        Number(locked.required_advance_amount ?? 0) > 0
          ? 'payment_pending'
          : requiresArtwork
            ? 'awaiting_artwork'
            : 'confirmed';

      const orderRes = await ordersService.createOrderFromTransaction(conn, {
        customerId,
        customerUserId: locked.customer_user_id ? Number(locked.customer_user_id) : null,
        salesExecutiveId: locked.assigned_to ? Number(locked.assigned_to) : null,
        createdByUserId: params.auth.user.id,
        sourceQuoteId: detail.id,
        orderSource: 'quotation_converted',
        orderChannel: locked.company_name ? 'corporate' : 'website',
        statusKey: initialOrderStatus,
        subtotalAmount: Number(locked.subtotal_amount),
        discountAmount: Number(locked.discount_amount),
        deliveryCharge: Number(locked.delivery_charge),
        taxAmount: Number(locked.tax_amount),
        totalAmount: Number(locked.total_amount),
        requiredAdvanceAmount: Number(locked.required_advance_amount ?? 0),
        advancePolicySnapshot: {
          source: 'quotation_approved_terms',
          quoteNumber: String(locked.quote_number),
          version: Number(locked.active_version_number),
          paymentTerms: locked.payment_terms ? String(locked.payment_terms) : null,
        },
        deliveryMethodId,
        deliveryZoneId,
        paymentMethodId,
        customerNameSnapshot: String(locked.contact_name),
        customerPhoneSnapshot: String(locked.contact_phone),
        customerEmailSnapshot: locked.contact_email ? String(locked.contact_email) : null,
        billingAddressSnapshot: shippingSnap,
        shippingAddressSnapshot: shippingSnap,
        customerNotes:
          sanitizePlainText(params.body.customerNotes, 1500) ||
          (locked.terms_text ? `Approved Quotation ${locked.quote_number} (v${locked.active_version_number})` : null),
        requiresArtwork,
        items: orderItems,
        initialHistoryNote: `Converted from approved Quotation ${locked.quote_number} (Version ${locked.active_version_number}).`,
      });

      if (requiresArtwork) {
        await artworkService.initializeArtworkForOrderTx(conn, {
          orderId: orderRes.orderId,
          customerId,
          actorUserId: params.auth.user.id,
          sourceQuoteId: detail.id,
        });
      }

      await conn.execute(
        `UPDATE custom_quotes SET status = 'converted', converted_order_id = ? WHERE id = ?`,
        [orderRes.orderId, detail.id],
      );

      await conn
        .execute(
          `INSERT INTO system_audit_logs (
            actor_user_id, module_key, action_type, entity_type, entity_id,
            summary, ip_address, user_agent
          ) VALUES (?, 'ecommerce_orders', 'QUOTATION_CONVERTED', 'custom_quotes', ?, ?, ?, ?)`,
          [
            params.auth.user.id,
            String(detail.id),
            `Converted quotation ${locked.quote_number} -> order ${orderRes.orderNumber}`,
            params.meta.ipAddress,
            params.meta.userAgent.slice(0, 500),
          ],
        )
        .catch(() => undefined);

      return orderRes;
    });

    return result;
  }

  async listAdminQuotations(query: { status?: string; q?: string; page: number; limit: number }) {
    return quotationsRepository.listQuotations(query);
  }

  async getAdminQuotation(auth: AuthContextData, idOrNumber: string | number) {
    const canViewCosts =
      auth.roles.includes('super_admin') || auth.permissions.includes('pricing.view_costs');
    const detail = await quotationsRepository.getDetail({
      idOrNumber,
      includeInternalCosts: canViewCosts,
    });
    if (!detail) {
      throw new AppError('Quotation not found.', 404, 'QUOTATION_NOT_FOUND');
    }
    return detail;
  }

  async getAdminQuotationDocument(
    auth: AuthContextData,
    idOrNumber: string | number,
    lang: 'en' | 'bn',
  ) {
    const detail = await this.getAdminQuotation(auth, idOrNumber);
    return buildQuotationDocumentHtml(detail, lang);
  }

  async createAdminQuotation(
    auth: AuthContextData,
    input: {
      customerId?: number | null;
      contactName: string;
      contactPhone: string;
      contactEmail?: string | null;
      companyName?: string | null;
      categoryId?: number | null;
      productId?: number | null;
      notes?: string | null;
      items: {
        productId?: number | null;
        itemTitle: string;
        quantity: number;
        widthInch?: number | null;
        heightInch?: number | null;
        dimensionUnit?: 'mm' | 'cm' | 'in' | 'ft' | 'm';
        pageCount?: number | null;
        sideMode?: 'single_side' | 'double_side';
        colorMode?: 'black_white' | 'single_color' | 'two_color' | 'full_color_cmyk';
        paperTypeId?: number | null;
        gsm?: number | null;
        finishingOptionCodes?: string[];
        isUrgent?: boolean;
        includeDesignService?: boolean;
        selections?: Record<string, string | number | boolean | string[]>;
        useDynamicPricing?: boolean;
        unitPrice?: number;
        discountAmount?: number;
        taxAmount?: number;
        notes?: string | null;
      }[];
    },
  ) {
    const dataset = await pricingRepository.loadEngineDataset();
    const builtItems = await this.buildQuoteItemsPayload(auth, input.items, dataset);
    const totals = calculateCheckoutTotals({
      lines: builtItems.map((it) => ({
        subtotal: Number(new Decimal(it.unitPrice).times(it.quantity).toDecimalPlaces(2).toFixed(2)),
        itemDiscountAmount: it.discountAmount,
        taxAmount: it.taxAmount,
        isTaxInclusive: false,
      })),
      couponDiscountAmount: 0,
      deliveryCharge: 0,
    });

    const created = await withTransaction(async (conn) =>
      quotationsRepository.createQuoteTx(conn, {
        customerId: input.customerId ?? null,
        contactName: sanitizePlainText(input.contactName, 150) || input.contactName,
        contactPhone: normalizeBangladeshPhone(input.contactPhone),
        contactEmail: input.contactEmail || null,
        companyName: sanitizePlainText(input.companyName, 191),
        categoryId: input.categoryId ?? null,
        productId: input.productId ?? null,
        status: 'in_review',
        validUntil: null,
        subtotalAmount: totals.subtotalAmount,
        discountAmount: totals.totalDiscountAmount,
        deliveryCharge: 0,
        taxAmount: totals.taxAmount,
        totalAmount: totals.grandTotal,
        requiredAdvanceAmount: 0,
        paymentTerms: null,
        termsText: null,
        notes: sanitizePlainText(input.notes, 2000),
        assignedTo: auth.user.id,
        createdBy: auth.user.id,
        items: builtItems,
        changeSummary: 'Created inside Admin Quotation Builder.',
      }),
    );

    return this.getAdminQuotation(auth, created.quoteId);
  }

  async updateAdminQuotation(
    auth: AuthContextData,
    idOrNumber: string | number,
    input: {
      status?: QuotationStatus;
      assignedTo?: number | null;
      validUntil?: string | null;
      deliveryMethodId?: number | null;
      deliveryZoneId?: number | null;
      deliveryCharge: number;
      discountAmount: number;
      requiredAdvanceAmount: number;
      paymentTerms?: string | null;
      termsText?: string | null;
      revisionNotes?: string | null;
      changeSummary?: string | null;
      publishVersion: boolean;
      items: {
        productId?: number | null;
        itemTitle: string;
        quantity: number;
        widthInch?: number | null;
        heightInch?: number | null;
        dimensionUnit?: 'mm' | 'cm' | 'in' | 'ft' | 'm';
        pageCount?: number | null;
        sideMode?: 'single_side' | 'double_side';
        colorMode?: 'black_white' | 'single_color' | 'two_color' | 'full_color_cmyk';
        paperTypeId?: number | null;
        gsm?: number | null;
        finishingOptionCodes?: string[];
        isUrgent?: boolean;
        includeDesignService?: boolean;
        selections?: Record<string, string | number | boolean | string[]>;
        useDynamicPricing?: boolean;
        unitPrice?: number;
        discountAmount?: number;
        taxAmount?: number;
        notes?: string | null;
      }[];
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    const existing = await this.getAdminQuotation(auth, idOrNumber);
    if (existing.convertedOrderId) {
      throw new AppError(
        'Converted quotations are locked and cannot be modified.',
        409,
        'QUOTATION_LOCKED_CONVERTED',
      );
    }

    const canPublish =
      auth.roles.includes('super_admin') ||
      auth.roles.includes('admin') ||
      auth.permissions.includes('quotations.publish');
    if (input.publishVersion && !canPublish) {
      throw new AppError(
        'You do not have permission (quotations.publish) to issue official quotations.',
        403,
        'FORBIDDEN_PUBLISH',
      );
    }

    const dataset = await pricingRepository.loadEngineDataset();
    const builtItems = await this.buildQuoteItemsPayload(auth, input.items, dataset);
    const totals = calculateCheckoutTotals({
      lines: builtItems.map((it) => ({
        subtotal: Number(new Decimal(it.unitPrice).times(it.quantity).toDecimalPlaces(2).toFixed(2)),
        itemDiscountAmount: it.discountAmount,
        taxAmount: it.taxAmount,
        isTaxInclusive: false,
      })),
      couponDiscountAmount: input.discountAmount,
      deliveryCharge: input.deliveryCharge,
    });

    await withTransaction(async (conn) => {
      const locked = await quotationsRepository.lockQuoteById(conn, existing.id);
      if (!locked) {
        throw new AppError('Quotation not found.', 404, 'QUOTATION_NOT_FOUND');
      }

      const nextStatus: QuotationStatus = input.publishVersion
        ? 'quoted'
        : input.status ?? (locked.status as QuotationStatus);
      const nextVersion = input.publishVersion
        ? Number(locked.active_version_number) + 1
        : Number(locked.active_version_number);

      await conn.execute(
        `UPDATE custom_quotes
         SET status = ?, active_version_number = ?, assigned_to = ?, valid_until = ?,
             delivery_method_id = ?, delivery_zone_id = ?, delivery_charge = ?,
             subtotal_amount = ?, discount_amount = ?, tax_amount = ?, total_amount = ?,
             required_advance_amount = ?, payment_terms = ?, terms_text = ?, revision_notes = ?
         WHERE id = ?`,
        [
          nextStatus,
          nextVersion,
          input.assignedTo !== undefined ? input.assignedTo : locked.assigned_to,
          input.validUntil !== undefined ? input.validUntil : locked.valid_until,
          input.deliveryMethodId !== undefined ? input.deliveryMethodId : locked.delivery_method_id,
          input.deliveryZoneId !== undefined ? input.deliveryZoneId : locked.delivery_zone_id,
          totals.deliveryCharge,
          totals.subtotalAmount,
          totals.totalDiscountAmount,
          totals.taxAmount,
          totals.grandTotal,
          input.requiredAdvanceAmount,
          sanitizePlainText(input.paymentTerms, 500),
          sanitizePlainText(input.termsText, 3000),
          sanitizePlainText(input.revisionNotes, 2000),
          existing.id,
        ],
      );

      await conn.execute(`DELETE FROM custom_quote_items WHERE quote_id = ?`, [existing.id]);
      for (const item of builtItems) {
        await conn.execute(
          `INSERT INTO custom_quote_items (
            quote_id, product_id, sku_snapshot, item_title, quantity,
            width_inch, height_inch, pricing_method, spec_snapshot_json,
            pricing_snapshot_json, internal_cost_snapshot_json,
            unit_price, discount_amount, tax_amount, line_total, is_manual_override, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            existing.id,
            item.productId,
            item.skuSnapshot,
            item.itemTitle,
            item.quantity,
            item.widthInch,
            item.heightInch,
            item.pricingMethod,
            JSON.stringify(item.specSnapshot),
            JSON.stringify(item.pricingSnapshot),
            item.internalCostSnapshot ? JSON.stringify(item.internalCostSnapshot) : null,
            item.unitPrice,
            item.discountAmount,
            item.taxAmount,
            item.lineTotal,
            item.isManualOverride ? 1 : 0,
            item.notes,
          ],
        );
      }

      if (input.publishVersion) {
        await conn.execute(
          `INSERT INTO custom_quote_versions (
            quote_id, version_number, status_at_version, quote_snapshot_json, items_snapshot_json,
            subtotal_amount, discount_amount, delivery_charge, tax_amount, total_amount,
            required_advance_amount, valid_until, terms_text, change_summary, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            existing.id,
            nextVersion,
            nextStatus,
            JSON.stringify({
              quoteNumber: existing.quoteNumber,
              paymentTerms: input.paymentTerms ?? null,
            }),
            JSON.stringify(builtItems),
            totals.subtotalAmount,
            totals.totalDiscountAmount,
            totals.deliveryCharge,
            totals.taxAmount,
            totals.grandTotal,
            input.requiredAdvanceAmount,
            input.validUntil ?? null,
            sanitizePlainText(input.termsText, 3000),
            sanitizePlainText(input.changeSummary, 500) || `Published Quotation Version ${nextVersion}`,
            auth.user.id,
          ],
        );

        if (locked.customer_user_id) {
          await conn
            .execute(
              `INSERT INTO notifications (
                recipient_user_id, event_key, title_en, title_bn, body_en, body_bn, reference_type, reference_id
              ) VALUES (?, 'quotation_published', ?, ?, ?, ?, 'custom_quote', ?)`,
              [
                locked.customer_user_id,
                `Quotation ${existing.quoteNumber} Ready (v${nextVersion})`,
                `কোটেশন ${existing.quoteNumber} প্রস্তুত (v${nextVersion})`,
                `Your custom quotation ${existing.quoteNumber} (Total: ৳${totals.grandTotal.toFixed(2)}) has been published for your review.`,
                `আপনার কাস্টম কোটেশন ${existing.quoteNumber} (মোট: ৳${totals.grandTotal.toFixed(2)}) অনুমোদনের জন্য পাঠানো হয়েছে।`,
                existing.id,
              ],
            )
            .catch(() => undefined);
        }
      }

      await conn
        .execute(
          `INSERT INTO system_audit_logs (
            actor_user_id, module_key, action_type, entity_type, entity_id,
            summary, ip_address, user_agent
          ) VALUES (?, 'ecommerce_orders', 'QUOTATION_UPDATED', 'custom_quotes', ?, ?, ?, ?)`,
          [
            auth.user.id,
            String(existing.id),
            `${input.publishVersion ? 'Published' : 'Saved'} ${existing.quoteNumber} v${nextVersion} (৳${totals.grandTotal.toFixed(2)})`,
            meta.ipAddress,
            meta.userAgent.slice(0, 500),
          ],
        )
        .catch(() => undefined);
    });

    return this.getAdminQuotation(auth, existing.id);
  }

  private async buildQuoteItemsPayload(
    auth: AuthContextData,
    items: {
      productId?: number | null;
      itemTitle: string;
      quantity: number;
      widthInch?: number | null;
      heightInch?: number | null;
      dimensionUnit?: 'mm' | 'cm' | 'in' | 'ft' | 'm';
      pageCount?: number | null;
      sideMode?: 'single_side' | 'double_side';
      colorMode?: 'black_white' | 'single_color' | 'two_color' | 'full_color_cmyk';
      paperTypeId?: number | null;
      gsm?: number | null;
      finishingOptionCodes?: string[];
      isUrgent?: boolean;
      includeDesignService?: boolean;
      selections?: Record<string, string | number | boolean | string[]>;
      useDynamicPricing?: boolean;
      unitPrice?: number;
      discountAmount?: number;
      taxAmount?: number;
      notes?: string | null;
    }[],
    dataset: Awaited<ReturnType<typeof pricingRepository.loadEngineDataset>>,
  ) {
    const canOverridePrice =
      auth.roles.includes('super_admin') ||
      auth.roles.includes('admin') ||
      auth.permissions.includes('pricing.override_price');

    const result = [];
    for (const item of items) {
      if (item.useDynamicPricing && item.productId) {
        const product = await pricingRepository.getProductForPricing({
          id: item.productId,
          includeInactive: true,
        });
        if (!product) {
          throw new AppError(`Product ID ${item.productId} not found.`, 404, 'PRODUCT_NOT_FOUND');
        }
        const out = calculateDynamicPrice(
          {
            product,
            quantity: item.quantity,
            width: item.widthInch,
            height: item.heightInch,
            dimensionUnit: item.dimensionUnit ?? 'in',
            pageCount: item.pageCount,
            sideMode: item.sideMode ?? 'double_side',
            colorMode: item.colorMode ?? 'full_color_cmyk',
            paperTypeId: item.paperTypeId,
            gsm: item.gsm,
            finishingOptionCodes: item.finishingOptionCodes ?? [],
            isUrgent: Boolean(item.isUrgent),
            includeDesignService: Boolean(item.includeDesignService),
            customerGroupId: null,
            selections: item.selections ?? {},
            manualPriceOverrideTotal: null,
          },
          dataset,
        );
        if (out.status === 'calculated') {
          result.push({
            productId: product.id,
            skuSnapshot: product.sku,
            itemTitle: sanitizePlainText(item.itemTitle, 180) || product.nameEn,
            quantity: item.quantity,
            widthInch: item.widthInch ?? null,
            heightInch: item.heightInch ?? null,
            pricingMethod: out.pricingMethod,
            specSnapshot: {
              dimensionUnit: item.dimensionUnit ?? 'in',
              selections: item.selections ?? {},
              finishingOptionCodes: item.finishingOptionCodes ?? [],
            },
            pricingSnapshot: out.publicBreakdown,
            internalCostSnapshot: out.internalCostBreakdown as unknown as Record<string, unknown>,
            unitPrice: out.unitPrice,
            discountAmount: out.discountAmount,
            taxAmount: out.taxAmount,
            lineTotal: out.estimatedTotal,
            isManualOverride: false,
            notes: sanitizePlainText(item.notes, 500),
          });
          continue;
        }
      }

      const unitPrice = Number(item.unitPrice ?? 0);
      if (unitPrice > 0 && !canOverridePrice && !item.useDynamicPricing) {
        throw new AppError(
          'Manual quote unit price entry requires pricing.override_price permission.',
          403,
          'FORBIDDEN_PRICE_OVERRIDE',
        );
      }
      const subtotal = new Decimal(unitPrice).times(item.quantity);
      const disc = new Decimal(item.discountAmount ?? 0);
      const tax = new Decimal(item.taxAmount ?? 0);
      const lineTotal = Decimal.max(0, subtotal.minus(disc).plus(tax)).toDecimalPlaces(2);

      result.push({
        productId: item.productId ?? null,
        skuSnapshot: null,
        itemTitle: sanitizePlainText(item.itemTitle, 180) || item.itemTitle,
        quantity: item.quantity,
        widthInch: item.widthInch ?? null,
        heightInch: item.heightInch ?? null,
        pricingMethod: 'manual_quote',
        specSnapshot: {
          dimensionUnit: item.dimensionUnit ?? 'in',
          selections: item.selections ?? {},
          finishingOptionCodes: item.finishingOptionCodes ?? [],
        },
        pricingSnapshot: [
          {
            code: 'manual_quote_rate',
            labelEn: 'Custom Estimated Rate',
            amount: Number(lineTotal.toFixed(2)),
          },
        ],
        internalCostSnapshot: null,
        unitPrice,
        discountAmount: Number(disc.toDecimalPlaces(2).toFixed(2)),
        taxAmount: Number(tax.toDecimalPlaces(2).toFixed(2)),
        lineTotal: Number(lineTotal.toFixed(2)),
        isManualOverride: unitPrice > 0,
        notes: sanitizePlainText(item.notes, 500),
      });
    }
    return result;
  }
}

export const quotationsService = new QuotationsService();
