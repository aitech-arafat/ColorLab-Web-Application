import fs from 'node:fs/promises';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { Decimal } from 'decimal.js';
import {
  executeWithConnection,
  queryRows,
  queryWithConnection,
  withTransaction,
} from '../../config/database.js';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { allocateNextDocumentNumber } from '../../utils/documentNumbering.js';
import { sanitizePlainText } from '../../utils/sanitizeText.js';
import {
  createOrPostJournalEntryTx,
  emitFinancialNotificationTx,
  getAccountByCodeTx,
  getSettingValueTx,
  syncPaymentAccountBalanceTx,
  toIsoDate,
  writeAccountingAuditTx,
} from '../accounting/accounting.posting.js';
import { renderPrintableReceiptHtml } from '../accounting/accounting.print.js';
import type { FinanceActorMeta } from '../accounting/accounting.service.js';
import type { JournalLineInput } from '../accounting/accounting.types.js';
import {
  deriveInvoicePaymentRollup,
  deriveOrderPaymentRollup,
  maskAccountIdentifier,
  roundBdt,
  validatePaymentAllocations,
  validateRefundEligibility,
  verifyGatewayWebhookHmac,
} from './payments.pure.js';
import { resolveSafeEvidenceFilePath, savePrivatePaymentEvidence } from './payments.storage.js';
import type { PaymentStatus } from './payments.types.js';

function getWebhookSecretForProvider(provider: string): string {
  switch (provider.toLowerCase()) {
    case 'sslcommerz':
      return env.PAYMENT_WEBHOOK_SSLCOMMERZ_SECRET;
    case 'bkash':
      return env.PAYMENT_WEBHOOK_BKASH_SECRET;
    case 'nagad':
      return env.PAYMENT_WEBHOOK_NAGAD_SECRET;
    default:
      return '';
  }
}

export class PaymentsService {
  // ==================== PAYMENT METHODS & ACCOUNTS ====================
  async listPaymentMethodsAndAccounts(customerOnly = false) {
    const [methods, accounts] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT * FROM payment_methods WHERE is_active = 1 ORDER BY sort_order ASC, id ASC`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT pa.*, a.account_code AS gl_code, a.name_en AS gl_name_en, pm.method_key
         FROM payment_accounts pa
         JOIN accounts a ON a.id = pa.gl_account_id
         LEFT JOIN payment_methods pm ON pm.id = pa.payment_method_id
         WHERE pa.is_active = 1 ${customerOnly ? 'AND pa.is_customer_visible = 1' : ''}
         ORDER BY pa.id ASC`,
      ),
    ]);

    return {
      methods: methods.map((m) => ({
        id: Number(m.id),
        methodKey: String(m.method_key),
        nameEn: String(m.name_en),
        nameBn: String(m.name_bn),
        methodType: String(m.method_type),
        instructionsEn: m.instructions_en ? String(m.instructions_en) : null,
        instructionsBn: m.instructions_bn ? String(m.instructions_bn) : null,
        requiresManualVerification: Boolean(m.requires_manual_verification),
      })),
      accounts: accounts.map((a) => ({
        id: Number(a.id),
        accountCode: String(a.account_code),
        accountType: String(a.account_type),
        nameEn: String(a.name_en),
        nameBn: String(a.name_bn),
        providerName: a.provider_name ? String(a.provider_name) : null,
        branchName: a.branch_name ? String(a.branch_name) : null,
        accountNumberMasked: a.account_number_masked ? String(a.account_number_masked) : null,
        routingNumber: a.routing_number ? String(a.routing_number) : null,
        paymentMethodId: a.payment_method_id ? Number(a.payment_method_id) : null,
        methodKey: a.method_key ? String(a.method_key) : null,
        publicInstructionsEn: a.public_instructions_en ? String(a.public_instructions_en) : null,
        publicInstructionsBn: a.public_instructions_bn ? String(a.public_instructions_bn) : null,
        ...(customerOnly
          ? {}
          : {
              glAccountId: Number(a.gl_account_id),
              glAccountLabel: `${a.gl_code} — ${a.gl_name_en}`,
              openingBalance: roundBdt(a.opening_balance || 0),
              currentBalance: roundBdt(a.current_balance || 0),
              isDefault: Boolean(a.is_default),
              isCustomerVisible: Boolean(a.is_customer_visible),
            }),
      })),
    };
  }

  async createPaymentAccount(meta: FinanceActorMeta, input: any) {
    return withTransaction(async (conn) => {
      const res = await executeWithConnection(
        conn,
        `INSERT INTO payment_accounts (
          account_code, account_type, name_en, name_bn, provider_name, branch_name,
          account_number_masked, routing_number, payment_method_id, gl_account_id,
          public_instructions_en, public_instructions_bn, is_default, is_customer_visible, is_active, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [
          input.accountCode.toUpperCase(),
          input.accountType,
          sanitizePlainText(input.nameEn, 150) || input.nameEn,
          sanitizePlainText(input.nameBn, 150) || input.nameBn,
          sanitizePlainText(input.providerName, 120),
          sanitizePlainText(input.branchName, 120),
          maskAccountIdentifier(input.accountNumberRaw),
          sanitizePlainText(input.routingNumber, 40),
          input.paymentMethodId ?? null,
          input.glAccountId,
          sanitizePlainText(input.publicInstructionsEn, 500),
          sanitizePlainText(input.publicInstructionsBn, 500),
          input.isDefault ? 1 : 0,
          input.isCustomerVisible ? 1 : 0,
          meta.actor.user.id,
        ],
      );
      const id = Number(res.insertId);
      await writeAccountingAuditTx(conn, {
        moduleKey: 'payment_management',
        actionType: 'PAYMENT_ACCOUNT_CREATED',
        entityType: 'payment_accounts',
        entityId: id,
        actorUserId: meta.actor.user.id,
        details: `Created payment account ${input.accountCode.toUpperCase()} (${input.nameEn})`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return { id };
    });
  }

  async updatePaymentAccount(meta: FinanceActorMeta, id: number, input: any) {
    return withTransaction(async (conn) => {
      const fields: string[] = [];
      const values: (string | number | null)[] = [];
      if (input.nameEn !== undefined) {
        fields.push('name_en = ?');
        values.push(sanitizePlainText(input.nameEn, 150) || input.nameEn);
      }
      if (input.nameBn !== undefined) {
        fields.push('name_bn = ?');
        values.push(sanitizePlainText(input.nameBn, 150) || input.nameBn);
      }
      if (input.providerName !== undefined) {
        fields.push('provider_name = ?');
        values.push(sanitizePlainText(input.providerName, 120));
      }
      if (input.branchName !== undefined) {
        fields.push('branch_name = ?');
        values.push(sanitizePlainText(input.branchName, 120));
      }
      if (input.accountNumberRaw !== undefined) {
        fields.push('account_number_masked = ?');
        values.push(maskAccountIdentifier(input.accountNumberRaw));
      }
      if (input.routingNumber !== undefined) {
        fields.push('routing_number = ?');
        values.push(sanitizePlainText(input.routingNumber, 40));
      }
      if (input.publicInstructionsEn !== undefined) {
        fields.push('public_instructions_en = ?');
        values.push(sanitizePlainText(input.publicInstructionsEn, 500));
      }
      if (input.publicInstructionsBn !== undefined) {
        fields.push('public_instructions_bn = ?');
        values.push(sanitizePlainText(input.publicInstructionsBn, 500));
      }
      if (input.isCustomerVisible !== undefined) {
        fields.push('is_customer_visible = ?');
        values.push(input.isCustomerVisible ? 1 : 0);
      }
      if (input.isActive !== undefined) {
        fields.push('is_active = ?');
        values.push(input.isActive ? 1 : 0);
      }
      fields.push('updated_by = ?');
      values.push(meta.actor.user.id, id);

      await executeWithConnection(conn, `UPDATE payment_accounts SET ${fields.join(', ')} WHERE id = ?`, values);
      return { id, updated: true };
    });
  }

  // ==================== LIST PAYMENTS (ADMIN & CUSTOMER) ====================
  async listPayments(params: {
    customerId?: number;
    orderId?: number;
    status?: string;
    methodId?: number;
  }) {
    const where: string[] = ['1=1'];
    const values: (string | number)[] = [];
    if (params.customerId) {
      where.push('p.customer_id = ?');
      values.push(params.customerId);
    }
    if (params.orderId) {
      where.push('p.order_id = ?');
      values.push(params.orderId);
    }
    if (params.status) {
      where.push('p.status = ?');
      values.push(params.status);
    }
    if (params.methodId) {
      where.push('p.payment_method_id = ?');
      values.push(params.methodId);
    }

    const rows = await queryRows<RowDataPacket[]>(
      `SELECT p.*,
              pm.method_key, pm.name_en AS method_name_en, pm.name_bn AS method_name_bn,
              pa.name_en AS account_name_en,
              o.order_number,
              si.invoice_number,
              c.customer_code, c.display_name AS customer_name,
              pr.id AS receipt_id, pr.receipt_number,
              u.full_name AS verified_by_name,
              (SELECT pe.evidence_uuid FROM payment_evidence pe WHERE pe.payment_id = p.id AND pe.is_archived = 0 ORDER BY pe.id DESC LIMIT 1) AS evidence_uuid
       FROM payments p
       JOIN payment_methods pm ON pm.id = p.payment_method_id
       LEFT JOIN payment_accounts pa ON pa.id = p.payment_account_id
       LEFT JOIN orders o ON o.id = p.order_id
       LEFT JOIN sales_invoices si ON si.id = p.sales_invoice_id
       LEFT JOIN customers c ON c.id = p.customer_id
       LEFT JOIN payment_receipts pr ON pr.payment_id = p.id
       LEFT JOIN users u ON u.id = p.verified_by
       WHERE ${where.join(' AND ')}
       ORDER BY p.created_at DESC
       LIMIT 200`,
      values,
    );

    return rows.map((r) => ({
      id: Number(r.id),
      paymentNumber: String(r.payment_number),
      orderId: r.order_id ? Number(r.order_id) : null,
      orderNumber: r.order_number ? String(r.order_number) : null,
      salesInvoiceId: r.sales_invoice_id ? Number(r.sales_invoice_id) : null,
      invoiceNumber: r.invoice_number ? String(r.invoice_number) : null,
      customerId: r.customer_id ? Number(r.customer_id) : null,
      customerCode: r.customer_code ? String(r.customer_code) : null,
      customerName: r.customer_name ? String(r.customer_name) : null,
      paymentMethodId: Number(r.payment_method_id),
      methodKey: String(r.method_key),
      methodNameEn: String(r.method_name_en),
      methodNameBn: String(r.method_name_bn),
      paymentAccountId: r.payment_account_id ? Number(r.payment_account_id) : null,
      paymentAccountName: r.account_name_en ? String(r.account_name_en) : null,
      paymentType: String(r.payment_type),
      isCustomerDeposit: Boolean(r.is_customer_deposit),
      amount: roundBdt(r.amount || 0),
      unallocatedAmount: roundBdt(r.unallocated_amount || 0),
      status: String(r.status) as PaymentStatus,
      externalReference: r.external_reference ? String(r.external_reference) : null,
      senderAccountMasked: r.sender_account_masked ? String(r.sender_account_masked) : null,
      senderPhoneMasked: r.sender_phone_masked ? String(r.sender_phone_masked) : null,
      duplicateWarningFlag: Boolean(r.duplicate_warning_flag),
      sourceChannel: String(r.source_channel || 'admin_counter'),
      receiptId: r.receipt_id ? Number(r.receipt_id) : null,
      receiptNumber: r.receipt_number ? String(r.receipt_number) : null,
      evidenceUuid: r.evidence_uuid ? String(r.evidence_uuid) : null,
      verifiedByName: r.verified_by_name ? String(r.verified_by_name) : null,
      verifiedAt: r.verified_at ? String(r.verified_at) : null,
      rejectionReason: r.rejection_reason ? String(r.rejection_reason) : null,
      notes: r.notes ? String(r.notes) : null,
      paidAt: r.paid_at ? String(r.paid_at) : null,
      createdAt: String(r.created_at),
    }));
  }

  // ==================== CUSTOMER PAYMENT PROOF SUBMISSION ====================
  async submitCustomerPayment(
    meta: FinanceActorMeta,
    customerId: number,
    input: {
      orderId?: number | null;
      salesInvoiceId?: number | null;
      paymentMethodId: number;
      paymentAccountId?: number | null;
      paymentType: 'advance' | 'partial' | 'full' | 'balance_settlement';
      amount: number;
      externalReference: string;
      senderAccount?: string | null;
      senderPhone?: string | null;
      notes?: string | null;
      idempotencyKey?: string;
    },
    evidenceFile?: { originalname: string; buffer: Buffer } | null,
  ) {
    // Save private evidence before transaction commit if provided; verify signature strictly
    let savedEvidence: Awaited<ReturnType<typeof savePrivatePaymentEvidence>> | null = null;
    if (evidenceFile) {
      savedEvidence = await savePrivatePaymentEvidence({
        scopeFolder: `customer-${customerId}`,
        originalName: evidenceFile.originalname,
        buffer: evidenceFile.buffer,
      });
    }

    return withTransaction(async (conn) => {
      if (input.idempotencyKey) {
        const dup = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, payment_number, status, amount FROM payments WHERE idempotency_key = ? LIMIT 1`,
          [input.idempotencyKey],
        );
        if (dup.length > 0) {
          return {
            id: Number(dup[0].id),
            paymentNumber: String(dup[0].payment_number),
            status: String(dup[0].status),
            amount: roundBdt(dup[0].amount),
            alreadyExisted: true,
          };
        }
      }

      // Enforce strict customer ownership of referenced Order / Invoice
      let resolvedOrderId = input.orderId ?? null;
      if (input.salesInvoiceId) {
        const invRows = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, order_id, customer_id FROM sales_invoices WHERE id = ? LIMIT 1`,
          [input.salesInvoiceId],
        );
        if (invRows.length === 0 || Number(invRows[0].customer_id) !== customerId) {
          throw new AppError('Sales invoice not found for your account.', 403, 'FORBIDDEN_INVOICE_PAYMENT');
        }
        resolvedOrderId = Number(invRows[0].order_id);
      }

      if (resolvedOrderId) {
        const ordRows = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, customer_id, order_number FROM orders WHERE id = ? LIMIT 1`,
          [resolvedOrderId],
        );
        if (ordRows.length === 0 || Number(ordRows[0].customer_id) !== customerId) {
          throw new AppError('Order not found for your account.', 403, 'FORBIDDEN_ORDER_PAYMENT');
        }
      }

      // Check duplicate external reference across existing non-rejected payments
      const extRef = sanitizePlainText(input.externalReference, 150) || input.externalReference;
      const dupRef = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id FROM payments WHERE external_reference = ? AND status != 'rejected' LIMIT 1`,
        [extRef],
      );
      const duplicateFlag = dupRef.length > 0 ? 1 : 0;

      const paymentNumber = await allocateNextDocumentNumber(conn, 'payment');
      const amt = roundBdt(input.amount);

      const ins = await executeWithConnection(
        conn,
        `INSERT INTO payments (
          payment_number, idempotency_key, order_id, sales_invoice_id, customer_id,
          payment_method_id, payment_account_id, payment_type, is_customer_deposit,
          amount, unallocated_amount, status, external_reference,
          sender_account_masked, sender_phone_masked, duplicate_warning_flag,
          source_channel, paid_at, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?, ?, 'customer_portal', NOW(), ?, ?)`,
        [
          paymentNumber,
          input.idempotencyKey ?? null,
          resolvedOrderId,
          input.salesInvoiceId ?? null,
          customerId,
          input.paymentMethodId,
          input.paymentAccountId ?? null,
          input.paymentType,
          resolvedOrderId ? 0 : 1,
          amt,
          amt,
          extRef,
          maskAccountIdentifier(input.senderAccount),
          maskAccountIdentifier(input.senderPhone),
          duplicateFlag,
          sanitizePlainText(input.notes, 500),
          meta.actor.user.id,
        ],
      );
      const paymentId = Number(ins.insertId);

      await executeWithConnection(
        conn,
        `INSERT INTO payment_status_history (payment_id, from_status, to_status, changed_by, notes)
         VALUES (?, NULL, 'submitted', ?, ?)`,
        [paymentId, meta.actor.user.id, `Customer submitted proof (${extRef})`],
      );

      if (savedEvidence) {
        await executeWithConnection(
          conn,
          `INSERT INTO payment_evidence (
            evidence_uuid, payment_id, original_filename, stored_filename, relative_path,
            mime_type, file_size_bytes, sha256_hash, uploaded_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            savedEvidence.evidenceUuid,
            paymentId,
            evidenceFile!.originalname.slice(0, 255),
            savedEvidence.storedFilename,
            savedEvidence.relativePath,
            savedEvidence.mimeType,
            savedEvidence.fileSizeBytes,
            savedEvidence.sha256Hash,
            meta.actor.user.id,
          ],
        );
      }

      await writeAccountingAuditTx(conn, {
        moduleKey: 'payment_management',
        actionType: 'CUSTOMER_PAYMENT_SUBMITTED',
        entityType: 'payments',
        entityId: paymentId,
        actorUserId: meta.actor.user.id,
        details: `Customer #${customerId} submitted ${paymentNumber} (৳${amt.toFixed(2)}, ref: ${extRef})${duplicateFlag ? ' [DUPLICATE REF FLAGGED]' : ''}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return {
        id: paymentId,
        paymentNumber,
        status: 'submitted',
        amount: amt,
        duplicateWarningFlag: Boolean(duplicateFlag),
        evidenceUuid: savedEvidence?.evidenceUuid ?? null,
        alreadyExisted: false,
      };
    });
  }

  // ==================== ADMIN RECORD PAYMENT & VERIFICATION ENGINE ====================
  async recordAdminPayment(
    meta: FinanceActorMeta,
    input: {
      customerId: number;
      orderId?: number | null;
      salesInvoiceId?: number | null;
      paymentMethodId: number;
      paymentAccountId: number;
      paymentType: 'advance' | 'partial' | 'full' | 'balance_settlement';
      isCustomerDeposit: boolean;
      amount: number;
      externalReference?: string | null;
      senderAccount?: string | null;
      senderPhone?: string | null;
      sourceChannel: 'admin_counter' | 'pos_phone' | 'cod_settlement';
      verifyImmediately: boolean;
      notes?: string | null;
      idempotencyKey?: string;
      allocations: Array<{ orderId: number; salesInvoiceId?: number | null; allocatedAmount: number }>;
    },
  ) {
    const canVerify =
      meta.actor.roles.includes('super_admin') || meta.actor.permissions.includes('payments.verify');
    if (input.verifyImmediately && !canVerify) {
      throw new AppError(
        'Recording counter payment as immediately verified requires payments.verify permission.',
        403,
        'PAYMENT_VERIFY_FORBIDDEN',
      );
    }

    return withTransaction(async (conn) => {
      if (input.idempotencyKey) {
        const dup = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, payment_number, status, amount FROM payments WHERE idempotency_key = ? LIMIT 1`,
          [input.idempotencyKey],
        );
        if (dup.length > 0) {
          return {
            id: Number(dup[0].id),
            paymentNumber: String(dup[0].payment_number),
            status: String(dup[0].status),
            amount: roundBdt(dup[0].amount),
            alreadyExisted: true,
          };
        }
      }

      const paymentNumber = await allocateNextDocumentNumber(conn, 'payment');
      const amt = roundBdt(input.amount);
      const extRef = sanitizePlainText(input.externalReference, 150);

      // Link active cash register if cash_counter account has an open session
      const openReg = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id FROM cash_register_sessions WHERE payment_account_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1`,
        [input.paymentAccountId],
      );
      const cashRegisterSessionId = openReg[0] ? Number(openReg[0].id) : null;

      const ins = await executeWithConnection(
        conn,
        `INSERT INTO payments (
          payment_number, idempotency_key, order_id, sales_invoice_id, customer_id,
          payment_method_id, payment_account_id, payment_type, is_customer_deposit,
          amount, unallocated_amount, status, external_reference,
          sender_account_masked, sender_phone_masked, source_channel, cash_register_session_id,
          paid_at, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?, ?, ?, NOW(), ?, ?)`,
        [
          paymentNumber,
          input.idempotencyKey ?? null,
          input.orderId ?? input.allocations[0]?.orderId ?? null,
          input.salesInvoiceId ?? input.allocations[0]?.salesInvoiceId ?? null,
          input.customerId,
          input.paymentMethodId,
          input.paymentAccountId,
          input.paymentType,
          input.isCustomerDeposit ? 1 : 0,
          amt,
          amt,
          extRef,
          maskAccountIdentifier(input.senderAccount),
          maskAccountIdentifier(input.senderPhone),
          input.sourceChannel,
          cashRegisterSessionId,
          sanitizePlainText(input.notes, 500),
          meta.actor.user.id,
        ],
      );
      const paymentId = Number(ins.insertId);

      await executeWithConnection(
        conn,
        `INSERT INTO payment_status_history (payment_id, from_status, to_status, changed_by, notes)
         VALUES (?, NULL, 'submitted', ?, 'Recorded by staff')`,
        [paymentId, meta.actor.user.id],
      );

      if (input.verifyImmediately) {
        const verified = await this.verifyPaymentTx(conn, meta, paymentId, {
          paymentAccountId: input.paymentAccountId,
          notes: input.notes ?? 'Verified at counter',
          allocations: input.allocations,
        });
        return { ...verified, alreadyExisted: false };
      }

      return { id: paymentId, paymentNumber, status: 'submitted', amount: amt, alreadyExisted: false };
    });
  }

  async verifyPayment(
    meta: FinanceActorMeta,
    paymentId: number,
    input: {
      paymentAccountId?: number | null;
      notes?: string | null;
      allocations: Array<{ orderId: number; salesInvoiceId?: number | null; allocatedAmount: number }>;
    },
  ) {
    return withTransaction((conn) => this.verifyPaymentTx(conn, meta, paymentId, input));
  }

  private async verifyPaymentTx(
    conn: PoolConnection,
    meta: FinanceActorMeta,
    paymentId: number,
    input: {
      paymentAccountId?: number | null;
      notes?: string | null;
      allocations: Array<{ orderId: number; salesInvoiceId?: number | null; allocatedAmount: number }>;
    },
  ) {
    const payRows = await queryWithConnection<RowDataPacket[]>(
      conn,
      `SELECT p.*, pm.name_en AS method_name_en, c.display_name AS customer_name, c.phone AS customer_phone, c.user_id AS customer_user_id
       FROM payments p
       JOIN payment_methods pm ON pm.id = p.payment_method_id
       LEFT JOIN customers c ON c.id = p.customer_id
       WHERE p.id = ? FOR UPDATE`,
      [paymentId],
    );
    if (payRows.length === 0) throw new AppError('Payment record not found.', 404, 'PAYMENT_NOT_FOUND');
    const pay = payRows[0];
    if (pay.status === 'verified') {
      throw new AppError('Payment is already verified.', 409, 'PAYMENT_ALREADY_VERIFIED');
    }
    if (pay.status === 'rejected' || pay.status === 'refunded') {
      throw new AppError(`Payment in "${pay.status}" status cannot be verified.`, 409, 'INVALID_PAYMENT_STATE');
    }

    const payAccId = input.paymentAccountId ?? (pay.payment_account_id ? Number(pay.payment_account_id) : null);
    if (!payAccId) {
      throw new AppError('Select the receiving Cash/Bank/MFS Payment Account to verify this payment.', 422, 'PAYMENT_ACCOUNT_REQUIRED');
    }

    const accRows = await queryWithConnection<RowDataPacket[]>(
      conn,
      `SELECT id, gl_account_id, name_en, account_type FROM payment_accounts WHERE id = ? FOR UPDATE`,
      [payAccId],
    );
    if (accRows.length === 0) throw new AppError('Payment account not found.', 404, 'PAYMENT_ACCOUNT_NOT_FOUND');
    const payAcc = accRows[0];

    const amt = roundBdt(pay.amount || 0);
    const defaultAllocations =
      input.allocations.length > 0
        ? input.allocations
        : pay.order_id
          ? [
              {
                orderId: Number(pay.order_id),
                salesInvoiceId: pay.sales_invoice_id ? Number(pay.sales_invoice_id) : null,
                allocatedAmount: amt,
              },
            ]
          : [];

    // Validate allocations against remaining order dues
    const enrichedAllocs = [];
    for (const a of defaultAllocations) {
      const ordRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, total_amount, paid_amount, due_amount, required_advance_amount, order_number FROM orders WHERE id = ? FOR UPDATE`,
        [a.orderId],
      );
      if (ordRows.length === 0) throw new AppError(`Order #${a.orderId} not found.`, 404, 'ORDER_NOT_FOUND');
      enrichedAllocs.push({
        ...a,
        targetRemainingDue: Number(ordRows[0].due_amount ?? ordRows[0].total_amount),
      });
    }

    const allocCheck = validatePaymentAllocations({
      paymentAmount: amt,
      alreadyAllocatedAmount: 0,
      alreadyRefundedAmount: 0,
      allocations: enrichedAllocs,
    });
    if (!allocCheck.valid) {
      throw new AppError(allocCheck.errors.join(' '), 422, 'INVALID_PAYMENT_ALLOCATIONS');
    }

    // Determine GL credit account: AR (1100) if commercial invoice exists on target(s), else Customer Advances (2020)
    const arAcc = await getAccountByCodeTx(conn, '1100');
    const advAcc = await getAccountByCodeTx(conn, '2020');
    if (!arAcc || !advAcc) throw new AppError('Core AR/Advance GL accounts (1100/2020) missing.', 500, 'CORE_GL_MISSING');

    let invoiceAppliedTotal = new Decimal(0);
    for (const a of enrichedAllocs) {
      if (a.salesInvoiceId) {
        invoiceAppliedTotal = invoiceAppliedTotal.plus(a.allocatedAmount);
      }
    }
    const advancePortion = Decimal.max(0, new Decimal(amt).minus(invoiceAppliedTotal));

    const lines: JournalLineInput[] = [
      {
        accountId: Number(payAcc.gl_account_id),
        debitAmount: amt,
        creditAmount: 0,
        memo: `Payment ${pay.payment_number} received into ${payAcc.name_en}`,
        orderId: pay.order_id ? Number(pay.order_id) : null,
      },
    ];
    if (invoiceAppliedTotal.gt(0)) {
      lines.push({
        accountId: Number(arAcc.id),
        debitAmount: 0,
        creditAmount: roundBdt(invoiceAppliedTotal),
        memo: `AR settlement — ${pay.payment_number}`,
        partyType: pay.customer_id ? 'customer' : 'none',
        partyId: pay.customer_id ? Number(pay.customer_id) : null,
        orderId: pay.order_id ? Number(pay.order_id) : null,
      });
    }
    if (advancePortion.gt(0)) {
      lines.push({
        accountId: Number(advAcc.id),
        debitAmount: 0,
        creditAmount: roundBdt(advancePortion),
        memo: `Customer advance/deposit — ${pay.payment_number}`,
        partyType: pay.customer_id ? 'customer' : 'none',
        partyId: pay.customer_id ? Number(pay.customer_id) : null,
        orderId: pay.order_id ? Number(pay.order_id) : null,
      });
    }

    const posted = await createOrPostJournalEntryTx(conn, {
      voucherType: 'receipt',
      entryDate: toIsoDate(pay.paid_at ?? new Date()),
      sourceModule: 'payment_management',
      sourceType: 'customer_payment_verified',
      sourceId: paymentId,
      referenceNumber: String(pay.payment_number),
      description: `Customer Payment ${pay.payment_number} verified (${pay.method_name_en})`,
      lines,
      actorUserId: meta.actor.user.id,
      idempotencyKey: `payment-verify:${paymentId}`,
      isAutoGenerated: true,
      allowControlAccounts: true,
      status: 'posted',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await executeWithConnection(
      conn,
      `UPDATE payments
       SET status = 'verified', payment_account_id = ?, unallocated_amount = ?,
           verified_by = ?, verified_at = NOW(), journal_entry_id = ?,
           notes = COALESCE(?, notes)
       WHERE id = ?`,
      [
        payAccId,
        allocCheck.unallocatedAmount,
        meta.actor.user.id,
        posted.journalEntryId,
        sanitizePlainText(input.notes, 500),
        paymentId,
      ],
    );

    await executeWithConnection(
      conn,
      `INSERT INTO payment_status_history (payment_id, from_status, to_status, changed_by, notes)
       VALUES (?, ?, 'verified', ?, ?)`,
      [paymentId, String(pay.status), meta.actor.user.id, sanitizePlainText(input.notes, 500) || 'Verified by finance'],
    );

    // Insert allocations & recalculate affected orders and invoices
    for (const alloc of enrichedAllocs) {
      await executeWithConnection(
        conn,
        `INSERT INTO payment_allocations (payment_id, order_id, sales_invoice_id, allocated_amount, status, allocated_by)
         VALUES (?, ?, ?, ?, 'active', ?)`,
        [paymentId, alloc.orderId, alloc.salesInvoiceId ?? null, roundBdt(alloc.allocatedAmount), meta.actor.user.id],
      );
      await this.recalculateOrderPaymentRollupTx(conn, alloc.orderId);
      if (alloc.salesInvoiceId) {
        await this.recalculateInvoiceRollupTx(conn, alloc.salesInvoiceId);
      }
    }

    // Update payment account & open cash register session expected cash
    await syncPaymentAccountBalanceTx(conn, payAccId, amt);
    if (pay.cash_register_session_id) {
      await executeWithConnection(
        conn,
        `UPDATE cash_register_sessions SET expected_cash = expected_cash + ? WHERE id = ? AND status = 'open'`,
        [amt, Number(pay.cash_register_session_id)],
      );
    }

    // Issue official CLP-RCP payment receipt
    const receiptNumber = await allocateNextDocumentNumber(conn, 'payment_receipt');
    await executeWithConnection(
      conn,
      `INSERT INTO payment_receipts (
        payment_id, receipt_number, receipt_type, customer_id, order_id, sales_invoice_id,
        amount, payload_snapshot_json, issued_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        paymentId,
        receiptNumber,
        enrichedAllocs.length === 0 ? 'deposit_receipt' : 'payment_receipt',
        pay.customer_id ? Number(pay.customer_id) : null,
        pay.order_id ? Number(pay.order_id) : null,
        pay.sales_invoice_id ? Number(pay.sales_invoice_id) : null,
        amt,
        JSON.stringify({
          paymentNumber: pay.payment_number,
          methodName: pay.method_name_en,
          accountName: payAcc.name_en,
          customerName: pay.customer_name,
          externalReference: pay.external_reference,
          amount: amt,
        }),
        meta.actor.user.id,
      ],
    );

    if (pay.customer_user_id) {
      await emitFinancialNotificationTx(conn, {
        recipientUserId: Number(pay.customer_user_id),
        eventKey: 'payment_verified',
        titleEn: `Payment ${pay.payment_number} Verified — Receipt ${receiptNumber}`,
        titleBn: `পেমেন্ট ${pay.payment_number} যাচাইকৃত — রসিদ ${receiptNumber}`,
        bodyEn: `Your payment of ৳${amt.toFixed(2)} has been verified. Official receipt ${receiptNumber} is ready.`,
        bodyBn: `আপনার ৳${amt.toFixed(2)} পেমেন্ট যাচাই করা হয়েছে। রসিদ ${receiptNumber} প্রস্তুত।`,
        referenceType: 'payment',
        referenceId: paymentId,
      });
    }

    return {
      id: paymentId,
      paymentNumber: String(pay.payment_number),
      status: 'verified',
      amount: amt,
      receiptNumber,
      journalEntryId: posted.journalEntryId,
    };
  }

  async rejectPayment(meta: FinanceActorMeta, paymentId: number, reason: string) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT p.*, c.user_id AS customer_user_id FROM payments p
         LEFT JOIN customers c ON c.id = p.customer_id WHERE p.id = ? FOR UPDATE`,
        [paymentId],
      );
      if (rows.length === 0) throw new AppError('Payment not found.', 404, 'PAYMENT_NOT_FOUND');
      const pay = rows[0];
      if (!['pending', 'submitted'].includes(String(pay.status))) {
        throw new AppError(`Payment in "${pay.status}" status cannot be rejected.`, 409, 'INVALID_PAYMENT_STATE');
      }

      const clean = sanitizePlainText(reason, 500) || reason;
      await executeWithConnection(
        conn,
        `UPDATE payments SET status = 'rejected', rejection_reason = ?, rejected_by = ?, rejected_at = NOW(), unallocated_amount = 0.00 WHERE id = ?`,
        [clean, meta.actor.user.id, paymentId],
      );
      await executeWithConnection(
        conn,
        `INSERT INTO payment_status_history (payment_id, from_status, to_status, changed_by, notes)
         VALUES (?, ?, 'rejected', ?, ?)`,
        [paymentId, String(pay.status), meta.actor.user.id, clean],
      );

      if (pay.customer_user_id) {
        await emitFinancialNotificationTx(conn, {
          recipientUserId: Number(pay.customer_user_id),
          eventKey: 'payment_rejected',
          titleEn: `Payment ${pay.payment_number} Needs Attention`,
          titleBn: `পেমেন্ট ${pay.payment_number} প্রত্যাখ্যাত হয়েছে`,
          bodyEn: `Your submitted payment (${pay.payment_number}) could not be verified: ${clean}`,
          bodyBn: `আপনার জমাকৃত পেমেন্ট (${pay.payment_number}) যাচাই করা যায়নি: ${clean}`,
          referenceType: 'payment',
          referenceId: paymentId,
        });
      }

      return { id: paymentId, status: 'rejected' };
    });
  }

  async allocatePayment(
    meta: FinanceActorMeta,
    paymentId: number,
    allocations: Array<{ orderId: number; salesInvoiceId?: number | null; allocatedAmount: number }>,
  ) {
    return withTransaction(async (conn) => {
      const payRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM payments WHERE id = ? FOR UPDATE`,
        [paymentId],
      );
      if (payRows.length === 0) throw new AppError('Payment not found.', 404, 'PAYMENT_NOT_FOUND');
      const pay = payRows[0];
      if (!['verified', 'partially_refunded'].includes(String(pay.status))) {
        throw new AppError('Only verified payments can be allocated.', 409, 'PAYMENT_NOT_VERIFIED');
      }

      const [allocSumRows, refSumRows] = await Promise.all([
        queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT COALESCE(SUM(allocated_amount), 0) AS s FROM payment_allocations WHERE payment_id = ? AND status = 'active'`,
          [paymentId],
        ),
        queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT COALESCE(SUM(amount), 0) AS s FROM payment_refunds WHERE payment_id = ? AND status = 'completed'`,
          [paymentId],
        ),
      ]);

      const check = validatePaymentAllocations({
        paymentAmount: Number(pay.amount || 0),
        alreadyAllocatedAmount: Number(allocSumRows[0]?.s || 0),
        alreadyRefundedAmount: Number(refSumRows[0]?.s || 0),
        allocations,
      });
      if (!check.valid) throw new AppError(check.errors.join(' '), 422, 'INVALID_PAYMENT_ALLOCATIONS');

      for (const a of allocations) {
        await executeWithConnection(
          conn,
          `INSERT INTO payment_allocations (payment_id, order_id, sales_invoice_id, allocated_amount, status, allocated_by)
           VALUES (?, ?, ?, ?, 'active', ?)`,
          [paymentId, a.orderId, a.salesInvoiceId ?? null, roundBdt(a.allocatedAmount), meta.actor.user.id],
        );
        await this.recalculateOrderPaymentRollupTx(conn, a.orderId);
        if (a.salesInvoiceId) {
          await this.recalculateInvoiceRollupTx(conn, a.salesInvoiceId);
          // Reclassify Customer Advance (2020) -> AR (1100) upon invoice allocation
          const arAcc = await getAccountByCodeTx(conn, '1100');
          const advAcc = await getAccountByCodeTx(conn, '2020');
          if (arAcc && advAcc) {
            await createOrPostJournalEntryTx(conn, {
              voucherType: 'journal',
              entryDate: toIsoDate(new Date()),
              sourceModule: 'payment_management',
              sourceType: 'advance_allocation',
              sourceId: paymentId,
              referenceNumber: String(pay.payment_number),
              description: `Allocate Customer Advance ${pay.payment_number} to Invoice #${a.salesInvoiceId}`,
              lines: [
                {
                  accountId: Number(advAcc.id),
                  debitAmount: roundBdt(a.allocatedAmount),
                  creditAmount: 0,
                  memo: `Apply customer advance`,
                  partyType: pay.customer_id ? 'customer' : 'none',
                  partyId: pay.customer_id ? Number(pay.customer_id) : null,
                  orderId: a.orderId,
                },
                {
                  accountId: Number(arAcc.id),
                  debitAmount: 0,
                  creditAmount: roundBdt(a.allocatedAmount),
                  memo: `Settle receivable invoice #${a.salesInvoiceId}`,
                  partyType: pay.customer_id ? 'customer' : 'none',
                  partyId: pay.customer_id ? Number(pay.customer_id) : null,
                  orderId: a.orderId,
                },
              ],
              actorUserId: meta.actor.user.id,
              isAutoGenerated: true,
              allowControlAccounts: true,
              status: 'posted',
              ipAddress: meta.ipAddress,
              userAgent: meta.userAgent,
            });
          }
        }
      }

      await executeWithConnection(
        conn,
        `UPDATE payments SET unallocated_amount = ? WHERE id = ?`,
        [check.unallocatedAmount, paymentId],
      );

      return { id: paymentId, allocatedTotal: check.totalAllocated, unallocatedAmount: check.unallocatedAmount };
    });
  }

  async recalculateOrderPaymentRollupTx(conn: PoolConnection, orderId: number) {
    const ordRows = await queryWithConnection<RowDataPacket[]>(
      conn,
      `SELECT id, total_amount, required_advance_amount FROM orders WHERE id = ? FOR UPDATE`,
      [orderId],
    );
    if (ordRows.length === 0) return;
    const ord = ordRows[0];

    const [allocRows, refRows] = await Promise.all([
      queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT COALESCE(SUM(pa.allocated_amount), 0) AS paid
         FROM payment_allocations pa
         JOIN payments p ON p.id = pa.payment_id
         WHERE pa.order_id = ? AND pa.status = 'active' AND p.status IN ('verified', 'partially_refunded', 'refunded')`,
        [orderId],
      ),
      queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT COALESCE(SUM(amount), 0) AS refunded
         FROM payment_refunds WHERE order_id = ? AND status = 'completed'`,
        [orderId],
      ),
    ]);

    const rollup = deriveOrderPaymentRollup({
      orderTotalAmount: Number(ord.total_amount || 0),
      requiredAdvanceAmount: Number(ord.required_advance_amount || 0),
      verifiedAllocatedPaid: Number(allocRows[0]?.paid || 0),
      completedRefundsOnOrder: Number(refRows[0]?.refunded || 0),
    });

    await executeWithConnection(
      conn,
      `UPDATE orders SET paid_amount = ?, due_amount = ?, payment_status = ? WHERE id = ?`,
      [rollup.paidAmount, rollup.dueAmount, rollup.paymentStatus, orderId],
    );
  }

  async recalculateInvoiceRollupTx(conn: PoolConnection, invoiceId: number) {
    const invRows = await queryWithConnection<RowDataPacket[]>(
      conn,
      `SELECT id, total_amount, credit_note_amount, due_date FROM sales_invoices WHERE id = ? FOR UPDATE`,
      [invoiceId],
    );
    if (invRows.length === 0) return;
    const inv = invRows[0];

    const allocRows = await queryWithConnection<RowDataPacket[]>(
      conn,
      `SELECT COALESCE(SUM(pa.allocated_amount), 0) AS paid
       FROM payment_allocations pa
       JOIN payments p ON p.id = pa.payment_id
       WHERE pa.sales_invoice_id = ? AND pa.status = 'active' AND p.status IN ('verified', 'partially_refunded')`,
      [invoiceId],
    );

    const rollup = deriveInvoicePaymentRollup({
      invoiceTotalAmount: Number(inv.total_amount || 0),
      paidAmount: Number(allocRows[0]?.paid || 0),
      creditNoteAmount: Number(inv.credit_note_amount || 0),
      dueDateIso: inv.due_date ? toIsoDate(inv.due_date) : null,
      asOfDateIso: toIsoDate(new Date()),
    });

    const legacyStatus =
      rollup.invoiceStatus === 'paid'
        ? 'paid'
        : rollup.invoiceStatus === 'partially_paid'
          ? 'partially_paid'
          : 'issued';

    await executeWithConnection(
      conn,
      `UPDATE sales_invoices SET paid_amount = ?, due_amount = ?, invoice_status = ?, status = ? WHERE id = ?`,
      [rollup.paidAmount, rollup.dueAmount, rollup.invoiceStatus, legacyStatus, invoiceId],
    );
  }

  async getPrintableReceiptHtml(paymentId: number, restrictCustomerId?: number | null): Promise<string> {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT pr.*, p.payment_number, p.external_reference, p.notes,
              pm.name_en AS method_name_en, pa.name_en AS account_name_en,
              o.order_number, si.invoice_number, c.display_name AS customer_name, c.phone AS customer_phone
       FROM payment_receipts pr
       JOIN payments p ON p.id = pr.payment_id
       JOIN payment_methods pm ON pm.id = p.payment_method_id
       LEFT JOIN payment_accounts pa ON pa.id = p.payment_account_id
       LEFT JOIN orders o ON o.id = pr.order_id
       LEFT JOIN sales_invoices si ON si.id = pr.sales_invoice_id
       LEFT JOIN customers c ON c.id = pr.customer_id
       WHERE pr.payment_id = ? LIMIT 1`,
      [paymentId],
    );
    if (rows.length === 0) throw new AppError('Payment receipt not found.', 404, 'RECEIPT_NOT_FOUND');
    const r = rows[0];
    if (restrictCustomerId && Number(r.customer_id) !== restrictCustomerId) {
      throw new AppError('You do not have permission to view this receipt.', 403, 'FORBIDDEN_RECEIPT_ACCESS');
    }

    return renderPrintableReceiptHtml({
      receiptNumber: String(r.receipt_number),
      paymentNumber: String(r.payment_number),
      receiptType: String(r.receipt_type),
      issuedAt: String(r.issued_at),
      customerName: String(r.customer_name || 'Customer'),
      customerPhone: r.customer_phone ? String(r.customer_phone) : null,
      orderNumber: r.order_number ? String(r.order_number) : null,
      invoiceNumber: r.invoice_number ? String(r.invoice_number) : null,
      methodName: String(r.method_name_en),
      accountName: r.account_name_en ? String(r.account_name_en) : null,
      externalReference: r.external_reference ? String(r.external_reference) : null,
      amount: roundBdt(r.amount || 0),
      notes: r.notes ? String(r.notes) : null,
    });
  }

  // ==================== REFUNDS (MAKER-CHECKER DUAL CONTROL) ====================
  async listRefunds(customerId?: number) {
    const where = customerId ? 'WHERE pr.customer_id = ?' : '';
    const params = customerId ? [customerId] : [];
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT pr.*, p.payment_number, o.order_number, c.display_name AS customer_name,
              pa.name_en AS payment_account_name, u1.full_name AS approved_by_name, u2.full_name AS processed_by_name
       FROM payment_refunds pr
       LEFT JOIN payments p ON p.id = pr.payment_id
       LEFT JOIN orders o ON o.id = pr.order_id
       LEFT JOIN customers c ON c.id = pr.customer_id
       LEFT JOIN payment_accounts pa ON pa.id = pr.payment_account_id
       LEFT JOIN users u1 ON u1.id = pr.approved_by
       LEFT JOIN users u2 ON u2.id = pr.processed_by
       ${where}
       ORDER BY pr.created_at DESC LIMIT 150`,
      params,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      refundNumber: String(r.refund_number),
      paymentId: r.payment_id ? Number(r.payment_id) : null,
      paymentNumber: r.payment_number ? String(r.payment_number) : null,
      orderId: r.order_id ? Number(r.order_id) : null,
      orderNumber: r.order_number ? String(r.order_number) : null,
      customerId: r.customer_id ? Number(r.customer_id) : null,
      customerName: r.customer_name ? String(r.customer_name) : null,
      paymentAccountName: r.payment_account_name ? String(r.payment_account_name) : null,
      refundMode: String(r.refund_mode || 'cash_bank_payout'),
      amount: roundBdt(r.amount || 0),
      reason: String(r.reason),
      status: String(r.status),
      externalReference: r.external_reference ? String(r.external_reference) : null,
      approvedByName: r.approved_by_name ? String(r.approved_by_name) : null,
      processedByName: r.processed_by_name ? String(r.processed_by_name) : null,
      createdAt: String(r.created_at),
    }));
  }

  async createRefundRequest(meta: FinanceActorMeta, input: any) {
    return withTransaction(async (conn) => {
      if (input.paymentId) {
        const payRows = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, amount, status FROM payments WHERE id = ? FOR UPDATE`,
          [input.paymentId],
        );
        if (payRows.length === 0) throw new AppError('Payment not found.', 404, 'PAYMENT_NOT_FOUND');
        const prevRef = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT COALESCE(SUM(amount), 0) AS s FROM payment_refunds WHERE payment_id = ? AND status IN ('pending', 'approved', 'completed')`,
          [input.paymentId],
        );
        const elig = validateRefundEligibility({
          paymentStatus: String(payRows[0].status) as PaymentStatus,
          paymentAmount: Number(payRows[0].amount || 0),
          alreadyRefundedAmount: Number(prevRef[0]?.s || 0),
          requestedRefundAmount: input.amount,
        });
        if (!elig.ok) throw new AppError(elig.error!, 422, 'REFUND_INELIGIBLE');
      }

      const refundNumber = await allocateNextDocumentNumber(conn, 'payment_refund');
      const ins = await executeWithConnection(
        conn,
        `INSERT INTO payment_refunds (
          refund_number, payment_id, order_id, customer_id, sales_invoice_id,
          credit_note_id, payment_account_id, refund_mode, amount, reason, external_reference, status, processed_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        [
          refundNumber,
          input.paymentId ?? null,
          input.orderId ?? null,
          input.customerId,
          input.salesInvoiceId ?? null,
          input.creditNoteId ?? null,
          input.paymentAccountId ?? null,
          input.refundMode,
          roundBdt(input.amount),
          sanitizePlainText(input.reason, 500) || input.reason,
          sanitizePlainText(input.externalReference, 150),
          meta.actor.user.id,
        ],
      );
      const id = Number(ins.insertId);
      await writeAccountingAuditTx(conn, {
        moduleKey: 'payment_management',
        actionType: 'REFUND_REQUESTED',
        entityType: 'payment_refunds',
        entityId: id,
        actorUserId: meta.actor.user.id,
        details: `Initiated refund ${refundNumber} for ৳${roundBdt(input.amount).toFixed(2)}: ${input.reason}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return { id, refundNumber, status: 'pending' };
    });
  }

  async approveRefund(meta: FinanceActorMeta, refundId: number) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM payment_refunds WHERE id = ? FOR UPDATE`,
        [refundId],
      );
      if (rows.length === 0) throw new AppError('Refund request not found.', 404, 'REFUND_NOT_FOUND');
      const ref = rows[0];
      if (ref.status !== 'pending') {
        throw new AppError(`Refund in "${ref.status}" status cannot be approved.`, 409, 'INVALID_REFUND_STATE');
      }

      const dualSetting = await getSettingValueTx(conn, 'refund_requires_dual_approval');
      const requireDual = dualSetting !== '0' && !meta.actor.roles.includes('super_admin');
      const elig = validateRefundEligibility({
        paymentStatus: null,
        paymentAmount: Number(ref.amount || 0),
        alreadyRefundedAmount: 0,
        requestedRefundAmount: Number(ref.amount || 0),
        refundCreatedBy: ref.processed_by ? Number(ref.processed_by) : null,
        approverUserId: meta.actor.user.id,
        requireDualControl: requireDual,
      });
      if (!elig.ok) throw new AppError(elig.error!, 403, 'MAKER_CHECKER_VIOLATION');

      await executeWithConnection(
        conn,
        `UPDATE payment_refunds SET status = 'approved', approved_by = ?, approved_at = NOW() WHERE id = ?`,
        [meta.actor.user.id, refundId],
      );
      await writeAccountingAuditTx(conn, {
        moduleKey: 'payment_management',
        actionType: 'REFUND_APPROVED',
        entityType: 'payment_refunds',
        entityId: refundId,
        actorUserId: meta.actor.user.id,
        details: `Approved refund ${ref.refund_number}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return { id: refundId, status: 'approved' };
    });
  }

  async completeRefund(
    meta: FinanceActorMeta,
    refundId: number,
    input: { paymentAccountId?: number | null; externalReference?: string | null },
  ) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT pr.*, c.user_id AS customer_user_id
         FROM payment_refunds pr
         LEFT JOIN customers c ON c.id = pr.customer_id
         WHERE pr.id = ? FOR UPDATE`,
        [refundId],
      );
      if (rows.length === 0) throw new AppError('Refund request not found.', 404, 'REFUND_NOT_FOUND');
      const ref = rows[0];
      if (ref.status !== 'approved') {
        throw new AppError('Refund must be approved before execution.', 409, 'REFUND_NOT_APPROVED');
      }

      const amt = roundBdt(ref.amount || 0);
      const advAcc = await getAccountByCodeTx(conn, '2020');
      const arAcc = await getAccountByCodeTx(conn, '1100');
      if (!advAcc || !arAcc) throw new AppError('Core GL accounts 1100/2020 missing.', 500, 'CORE_GL_MISSING');

      let journalEntryId: number | null = null;
      const payAccId = input.paymentAccountId ?? (ref.payment_account_id ? Number(ref.payment_account_id) : null);

      if (ref.refund_mode === 'cash_bank_payout' || ref.refund_mode === 'gateway_refund') {
        if (!payAccId) {
          throw new AppError('Select payout Cash/Bank/MFS Payment Account to complete refund.', 422, 'PAYMENT_ACCOUNT_REQUIRED');
        }
        const paRows = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, gl_account_id FROM payment_accounts WHERE id = ? FOR UPDATE`,
          [payAccId],
        );
        if (paRows.length === 0) throw new AppError('Payment account not found.', 404, 'PAYMENT_ACCOUNT_NOT_FOUND');

        const posted = await createOrPostJournalEntryTx(conn, {
          voucherType: 'payment',
          entryDate: toIsoDate(new Date()),
          sourceModule: 'payment_management',
          sourceType: 'customer_refund_completed',
          sourceId: refundId,
          referenceNumber: String(ref.refund_number),
          description: `Customer Refund ${ref.refund_number} paid out: ${ref.reason}`,
          lines: [
            {
              accountId: Number(advAcc.id),
              debitAmount: amt,
              creditAmount: 0,
              memo: `Refund ${ref.refund_number}`,
              partyType: ref.customer_id ? 'customer' : 'none',
              partyId: ref.customer_id ? Number(ref.customer_id) : null,
              orderId: ref.order_id ? Number(ref.order_id) : null,
            },
            {
              accountId: Number(paRows[0].gl_account_id),
              debitAmount: 0,
              creditAmount: amt,
              memo: `Refund payout ${ref.refund_number}`,
              orderId: ref.order_id ? Number(ref.order_id) : null,
            },
          ],
          actorUserId: meta.actor.user.id,
          idempotencyKey: `refund-complete:${refundId}`,
          isAutoGenerated: true,
          allowControlAccounts: true,
          status: 'posted',
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });
        journalEntryId = posted.journalEntryId;
        await syncPaymentAccountBalanceTx(conn, payAccId, -amt);
      } else {
        // Customer credit wallet mode: Dr AR / Cr Customer Advances (retained as reusable credit)
        const posted = await createOrPostJournalEntryTx(conn, {
          voucherType: 'journal',
          entryDate: toIsoDate(new Date()),
          sourceModule: 'payment_management',
          sourceType: 'customer_refund_credit',
          sourceId: refundId,
          referenceNumber: String(ref.refund_number),
          description: `Customer Refund ${ref.refund_number} retained as Customer Credit`,
          lines: [
            {
              accountId: Number(arAcc.id),
              debitAmount: amt,
              creditAmount: 0,
              memo: `Transfer refund credit`,
              partyType: ref.customer_id ? 'customer' : 'none',
              partyId: ref.customer_id ? Number(ref.customer_id) : null,
            },
            {
              accountId: Number(advAcc.id),
              debitAmount: 0,
              creditAmount: amt,
              memo: `Customer wallet credit ${ref.refund_number}`,
              partyType: ref.customer_id ? 'customer' : 'none',
              partyId: ref.customer_id ? Number(ref.customer_id) : null,
            },
          ],
          actorUserId: meta.actor.user.id,
          idempotencyKey: `refund-complete:${refundId}`,
          isAutoGenerated: true,
          allowControlAccounts: true,
          status: 'posted',
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });
        journalEntryId = posted.journalEntryId;
      }

      await executeWithConnection(
        conn,
        `UPDATE payment_refunds
         SET status = 'completed', payment_account_id = COALESCE(?, payment_account_id),
             external_reference = COALESCE(?, external_reference),
             processed_by = ?, processed_at = NOW(), journal_entry_id = ?
         WHERE id = ?`,
        [payAccId, sanitizePlainText(input.externalReference, 150), meta.actor.user.id, journalEntryId, refundId],
      );

      if (ref.payment_id) {
        const payRows = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, amount FROM payments WHERE id = ? FOR UPDATE`,
          [Number(ref.payment_id)],
        );
        const totalRef = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT COALESCE(SUM(amount), 0) AS s FROM payment_refunds WHERE payment_id = ? AND status = 'completed'`,
          [Number(ref.payment_id)],
        );
        if (payRows.length > 0) {
          const nextStatus =
            new Decimal(totalRef[0]?.s || 0).gte(new Decimal(payRows[0].amount || 0).minus('0.01'))
              ? 'refunded'
              : 'partially_refunded';
          await executeWithConnection(conn, `UPDATE payments SET status = ? WHERE id = ?`, [
            nextStatus,
            Number(ref.payment_id),
          ]);
        }
      }

      if (ref.order_id) {
        await this.recalculateOrderPaymentRollupTx(conn, Number(ref.order_id));
      }

      if (ref.customer_user_id) {
        await emitFinancialNotificationTx(conn, {
          recipientUserId: Number(ref.customer_user_id),
          eventKey: 'refund_completed',
          titleEn: `Refund ${ref.refund_number} Completed`,
          titleBn: `রিফান্ড ${ref.refund_number} সম্পন্ন হয়েছে`,
          bodyEn: `Your refund of ৳${amt.toFixed(2)} has been processed.`,
          bodyBn: `আপনার ৳${amt.toFixed(2)} রিফান্ড প্রক্রিয়া সম্পন্ন হয়েছে।`,
          referenceType: 'payment_refund',
          referenceId: refundId,
        });
      }

      return { id: refundId, status: 'completed', journalEntryId };
    });
  }

  async rejectRefund(meta: FinanceActorMeta, refundId: number, reason: string) {
    return withTransaction(async (conn) => {
      const clean = sanitizePlainText(reason, 500) || reason;
      const res = await executeWithConnection(
        conn,
        `UPDATE payment_refunds SET status = 'rejected', rejected_reason = ?, approved_by = ?, approved_at = NOW()
         WHERE id = ? AND status IN ('pending', 'approved')`,
        [clean, meta.actor.user.id, refundId],
      );
      if (res.affectedRows === 0) throw new AppError('Refund cannot be rejected in current status.', 409, 'INVALID_REFUND_STATE');
      return { id: refundId, status: 'rejected' };
    });
  }

  // ==================== CASH REGISTER SESSIONS ====================
  async listCashRegisters() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT crs.*, pa.name_en AS payment_account_name, u1.full_name AS opened_by_name, u2.full_name AS closed_by_name
       FROM cash_register_sessions crs
       JOIN payment_accounts pa ON pa.id = crs.payment_account_id
       LEFT JOIN users u1 ON u1.id = crs.opened_by
       LEFT JOIN users u2 ON u2.id = crs.closed_by
       ORDER BY crs.opened_at DESC LIMIT 50`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      sessionNumber: String(r.session_number),
      paymentAccountId: Number(r.payment_account_id),
      paymentAccountName: String(r.payment_account_name),
      openedByName: r.opened_by_name ? String(r.opened_by_name) : null,
      openedAt: String(r.opened_at),
      openingCash: roundBdt(r.opening_cash || 0),
      expectedCash: roundBdt(r.expected_cash || 0),
      countedCash: r.counted_cash !== null ? roundBdt(r.counted_cash) : null,
      varianceAmount: r.variance_amount !== null ? roundBdt(r.variance_amount) : null,
      status: String(r.status),
      closedByName: r.closed_by_name ? String(r.closed_by_name) : null,
      closedAt: r.closed_at ? String(r.closed_at) : null,
      notes: r.notes ? String(r.notes) : null,
    }));
  }

  async openCashRegister(
    meta: FinanceActorMeta,
    input: { paymentAccountId: number; openingCash: number; notes?: string | null },
  ) {
    return withTransaction(async (conn) => {
      const openCheck = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id FROM cash_register_sessions WHERE payment_account_id = ? AND status = 'open' FOR UPDATE`,
        [input.paymentAccountId],
      );
      if (openCheck.length > 0) {
        throw new AppError('This cash counter already has an open register session.', 409, 'REGISTER_ALREADY_OPEN');
      }
      const sessionNumber = await allocateNextDocumentNumber(conn, 'cash_register');
      const openAmt = roundBdt(input.openingCash);
      const ins = await executeWithConnection(
        conn,
        `INSERT INTO cash_register_sessions (
          session_number, payment_account_id, opened_by, opening_cash, expected_cash, status, notes
        ) VALUES (?, ?, ?, ?, ?, 'open', ?)`,
        [sessionNumber, input.paymentAccountId, meta.actor.user.id, openAmt, openAmt, sanitizePlainText(input.notes, 500)],
      );
      return { id: Number(ins.insertId), sessionNumber, status: 'open' };
    });
  }

  async closeCashRegister(
    meta: FinanceActorMeta,
    sessionId: number,
    input: { countedCash: number; notes?: string | null },
  ) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM cash_register_sessions WHERE id = ? FOR UPDATE`,
        [sessionId],
      );
      if (rows.length === 0) throw new AppError('Cash register session not found.', 404, 'REGISTER_NOT_FOUND');
      const reg = rows[0];
      if (reg.status !== 'open') throw new AppError('Cash register session is already closed.', 409, 'REGISTER_NOT_OPEN');

      const counted = roundBdt(input.countedCash);
      const expected = roundBdt(reg.expected_cash || 0);
      const variance = roundBdt(new Decimal(counted).minus(expected));
      const nextStatus = Math.abs(variance) >= 0.01 ? 'discrepancy_flagged' : 'closed';

      await executeWithConnection(
        conn,
        `UPDATE cash_register_sessions
         SET counted_cash = ?, variance_amount = ?, status = ?, closed_by = ?, closed_at = NOW(), notes = COALESCE(?, notes)
         WHERE id = ?`,
        [counted, variance, nextStatus, meta.actor.user.id, sanitizePlainText(input.notes, 500), sessionId],
      );

      await writeAccountingAuditTx(conn, {
        moduleKey: 'payment_management',
        actionType: 'CASH_REGISTER_CLOSED',
        entityType: 'cash_register_sessions',
        entityId: sessionId,
        actorUserId: meta.actor.user.id,
        details: `Closed ${reg.session_number}: expected ৳${expected.toFixed(2)}, counted ৳${counted.toFixed(2)}, variance ৳${variance.toFixed(2)}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return { id: sessionId, status: nextStatus, expectedCash: expected, countedCash: counted, varianceAmount: variance };
    });
  }

  // ==================== PRIVATE PAYMENT EVIDENCE DOWNLOAD ====================
  async getEvidenceForDownload(actor: FinanceActorMeta['actor'], evidenceUuid: string) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT pe.*, p.customer_id
       FROM payment_evidence pe
       LEFT JOIN payments p ON p.id = pe.payment_id
       WHERE pe.evidence_uuid = ? AND pe.is_archived = 0 LIMIT 1`,
      [evidenceUuid],
    );
    if (rows.length === 0) throw new AppError('Payment evidence not found.', 404, 'EVIDENCE_NOT_FOUND');
    const ev = rows[0];

    const canViewAll =
      actor.roles.includes('super_admin') ||
      actor.permissions.includes('payments.view_all') ||
      actor.permissions.includes('accounting.view');

    if (!canViewAll) {
      const custRows = await queryRows<RowDataPacket[]>(
        `SELECT id FROM customers WHERE user_id = ? LIMIT 1`,
        [actor.user.id],
      );
      const myCustId = custRows[0] ? Number(custRows[0].id) : -1;
      if (!ev.customer_id || Number(ev.customer_id) !== myCustId) {
        throw new AppError('You are not authorized to access this payment evidence.', 403, 'FORBIDDEN_EVIDENCE_ACCESS');
      }
    }

    const absPath = resolveSafeEvidenceFilePath(String(ev.relative_path));
    await fs.access(absPath).catch(() => {
      throw new AppError('Payment evidence file is missing from private storage.', 404, 'EVIDENCE_FILE_MISSING');
    });

    return {
      absPath,
      mimeType: String(ev.mime_type),
      originalFilename: String(ev.original_filename),
    };
  }

  // ==================== GATEWAY CONFIGS & SIGNED WEBHOOKS ====================
  async listGatewayConfigs() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT pgc.*, pa.name_en AS settlement_account_name, a.account_code AS fee_gl_code, a.name_en AS fee_gl_name
       FROM payment_gateway_configs pgc
       LEFT JOIN payment_accounts pa ON pa.id = pgc.settlement_account_id
       LEFT JOIN accounts a ON a.id = pgc.fee_expense_account_id
       ORDER BY pgc.id ASC`,
    );
    return rows.map((r) => {
      const providerKey = String(r.provider_key);
      const secretConfigured = Boolean(getWebhookSecretForProvider(providerKey).trim());
      return {
        id: Number(r.id),
        providerKey,
        displayName: String(r.display_name),
        environment: String(r.environment),
        isEnabled: Boolean(r.is_enabled),
        settlementAccountId: r.settlement_account_id ? Number(r.settlement_account_id) : null,
        settlementAccountName: r.settlement_account_name ? String(r.settlement_account_name) : null,
        feeExpenseAccountId: r.fee_expense_account_id ? Number(r.fee_expense_account_id) : null,
        feeGlLabel: r.fee_gl_code ? `${r.fee_gl_code} — ${r.fee_gl_name}` : null,
        callbackBaseUrl: r.callback_base_url ? String(r.callback_base_url) : null,
        credentialsStatus: secretConfigured ? 'configured' : 'unconfigured',
      };
    });
  }

  async updateGatewayConfig(meta: FinanceActorMeta, id: number, input: any) {
    return withTransaction(async (conn) => {
      const fields: string[] = [];
      const values: (string | number | null)[] = [];
      if (input.environment !== undefined) {
        fields.push('environment = ?');
        values.push(input.environment);
      }
      if (input.isEnabled !== undefined) {
        fields.push('is_enabled = ?');
        values.push(input.isEnabled ? 1 : 0);
      }
      if (input.settlementAccountId !== undefined) {
        fields.push('settlement_account_id = ?');
        values.push(input.settlementAccountId);
      }
      if (input.feeExpenseAccountId !== undefined) {
        fields.push('fee_expense_account_id = ?');
        values.push(input.feeExpenseAccountId);
      }
      if (input.callbackBaseUrl !== undefined) {
        fields.push('callback_base_url = ?');
        values.push(input.callbackBaseUrl);
      }
      fields.push('updated_by = ?');
      values.push(meta.actor.user.id, id);

      await executeWithConnection(
        conn,
        `UPDATE payment_gateway_configs SET ${fields.join(', ')} WHERE id = ?`,
        values,
      );
      return { id, updated: true };
    });
  }

  async handleGatewayWebhook(params: {
    provider: string;
    rawBody: string;
    signatureHeader: string | undefined;
    payload: Record<string, unknown>;
  }) {
    const providerKey = params.provider.toLowerCase();
    if (!['sslcommerz', 'bkash', 'nagad'].includes(providerKey)) {
      throw new AppError('Unsupported payment gateway provider.', 400, 'UNSUPPORTED_GATEWAY');
    }

    const secret = getWebhookSecretForProvider(providerKey);
    const sigCheck = verifyGatewayWebhookHmac({
      rawBody: params.rawBody,
      signatureHeader: params.signatureHeader,
      secret,
    });

    if (!sigCheck.valid) {
      const statusCode = sigCheck.reason === 'GATEWAY_WEBHOOK_SECRET_NOT_CONFIGURED' ? 503 : 401;
      throw new AppError(
        sigCheck.reason === 'GATEWAY_WEBHOOK_SECRET_NOT_CONFIGURED'
          ? `Gateway webhook secret for ${providerKey} is not configured on the server.`
          : 'Invalid or missing gateway webhook HMAC-SHA256 signature.',
        statusCode,
        sigCheck.reason || 'INVALID_WEBHOOK_SIGNATURE',
      );
    }

    const txnId = String(params.payload.transaction_id || params.payload.tran_id || params.payload.trxID || '');
    const idempKey = `${providerKey}:${txnId || Date.now()}`;

    return withTransaction(async (conn) => {
      const existing = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, event_status FROM payment_gateway_events WHERE event_idempotency_key = ? LIMIT 1`,
        [idempKey],
      );
      if (existing.length > 0) {
        return { accepted: true, duplicate: true, eventId: Number(existing[0].id) };
      }

      const amt = params.payload.amount ? roundBdt(Number(params.payload.amount)) : null;
      const orderId = params.payload.order_id ? Number(params.payload.order_id) : null;

      const ins = await executeWithConnection(
        conn,
        `INSERT INTO payment_gateway_events (
          provider_key, event_idempotency_key, order_id, gateway_txn_id,
          signature_valid, event_status, amount, raw_payload_json, processed_at
        ) VALUES (?, ?, ?, ?, 1, 'verified', ?, ?, NOW())`,
        [providerKey, idempKey, orderId, txnId || null, amt, JSON.stringify(params.payload)],
      );

      return { accepted: true, duplicate: false, eventId: Number(ins.insertId) };
    });
  }
}

export const paymentsService = new PaymentsService();
