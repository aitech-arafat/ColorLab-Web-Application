import crypto from 'node:crypto';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { Decimal } from 'decimal.js';
import { executeWithConnection, queryWithConnection } from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import {
  allocateNextDocumentNumber,
  type DocumentSequenceKey,
} from '../../utils/documentNumbering.js';
import {
  applyNormalBalanceDelta,
  findPostingPeriodForDate,
  roundMoney,
  validateJournalEntryLines,
} from './accounting.pure.js';
import type {
  AccountRuleMeta,
  FinancialPeriodSpan,
  JournalLineInput,
  JournalStatus,
  NormalBalance,
  VoucherType,
} from './accounting.types.js';

interface AccountRow extends RowDataPacket {
  id: string | number;
  account_code: string;
  account_subtype: string;
  normal_balance: NormalBalance;
  current_balance: string | number;
  is_active: number;
  is_posting_allowed: number;
  is_control_account: number;
  parent_account_id: string | number | null;
}

interface PeriodRow extends RowDataPacket {
  id: string | number;
  start_date: string | Date;
  end_date: string | Date;
  status: 'open' | 'closed' | 'locked';
}

interface EventMappingRow extends RowDataPacket {
  id: string | number;
  event_key: string;
  module_key: string;
  debit_account_id: string | number | null;
  credit_account_id: string | number | null;
  tax_account_id: string | number | null;
  clearing_account_id: string | number | null;
  is_auto_post_enabled: number;
  requires_policy_config: number;
  policy_setting_key: string | null;
}

export function toIsoDate(d: string | Date | null | undefined): string {
  if (!d) return new Date().toISOString().slice(0, 10);
  if (d instanceof Date) return d.toISOString().slice(0, 10);
  return String(d).slice(0, 10);
}

export function voucherTypeToSequenceKey(voucherType: VoucherType): DocumentSequenceKey {
  switch (voucherType) {
    case 'receipt':
      return 'receipt_voucher';
    case 'payment':
      return 'payment_voucher';
    case 'contra':
      return 'contra_voucher';
    default:
      return 'journal_entry';
  }
}

export async function getSettingValueTx(
  conn: PoolConnection,
  settingKey: string,
): Promise<string | null> {
  const rows = await queryWithConnection<RowDataPacket[]>(
    conn,
    `SELECT setting_value FROM settings WHERE setting_key = ? LIMIT 1`,
    [settingKey],
  );
  return rows[0]?.setting_value !== undefined && rows[0]?.setting_value !== null
    ? String(rows[0].setting_value)
    : null;
}

export async function getAccountByCodeTx(
  conn: PoolConnection,
  accountCode: string,
): Promise<AccountRow | null> {
  const rows = await queryWithConnection<AccountRow[]>(
    conn,
    `SELECT id, account_code, account_subtype, normal_balance, current_balance, is_active, is_posting_allowed, is_control_account, parent_account_id
     FROM accounts WHERE account_code = ? LIMIT 1`,
    [accountCode],
  );
  return rows[0] ?? null;
}

export async function writeAccountingAuditTx(
  conn: PoolConnection,
  params: {
    journalEntryId?: number | null;
    moduleKey?: string;
    actionType: string;
    entityType?: string;
    entityId?: number | null;
    actorUserId?: number | null;
    details: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  },
): Promise<void> {
  await executeWithConnection(
    conn,
    `INSERT INTO accounting_audit_logs (
      journal_entry_id, module_key, action_type, entity_type, entity_id,
      actor_user_id, details, ip_address, user_agent
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      params.journalEntryId ?? null,
      params.moduleKey ?? 'accounting',
      params.actionType,
      params.entityType ?? null,
      params.entityId ?? null,
      params.actorUserId ?? null,
      params.details.slice(0, 500),
      params.ipAddress ?? null,
      params.userAgent ? params.userAgent.slice(0, 255) : null,
    ],
  );
}

export async function emitFinancialNotificationTx(
  conn: PoolConnection,
  params: {
    recipientUserId: number | null;
    eventKey: string;
    titleEn: string;
    titleBn: string;
    bodyEn: string;
    bodyBn: string;
    referenceType: string;
    referenceId: number;
  },
): Promise<void> {
  if (!params.recipientUserId) return;
  await executeWithConnection(
    conn,
    `INSERT INTO notifications (
      recipient_user_id, event_key, title_en, title_bn, body_en, body_bn, reference_type, reference_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      params.recipientUserId,
      params.eventKey,
      params.titleEn.slice(0, 180),
      params.titleBn.slice(0, 180),
      params.bodyEn.slice(0, 500),
      params.bodyBn.slice(0, 500),
      params.referenceType,
      params.referenceId,
    ],
  ).catch(() => undefined);
}

export async function syncPaymentAccountBalanceTx(
  conn: PoolConnection,
  paymentAccountId: number,
  deltaAmount: number,
): Promise<number> {
  const rows = await queryWithConnection<RowDataPacket[]>(
    conn,
    `SELECT id, current_balance FROM payment_accounts WHERE id = ? FOR UPDATE`,
    [paymentAccountId],
  );
  if (rows.length === 0) {
    throw new AppError('Payment account not found.', 404, 'PAYMENT_ACCOUNT_NOT_FOUND');
  }
  const next = roundMoney(new Decimal(rows[0].current_balance || 0).plus(deltaAmount));
  await executeWithConnection(
    conn,
    `UPDATE payment_accounts SET current_balance = ? WHERE id = ?`,
    [next, paymentAccountId],
  );
  return next;
}

export interface PostJournalTxInput {
  voucherType: VoucherType;
  entryDate: string;
  transactionDate?: string;
  sourceModule: string;
  sourceType: string;
  sourceId?: number | null;
  referenceNumber?: string | null;
  productionJobId?: number | null;
  costCenter?: string | null;
  description: string;
  lines: JournalLineInput[];
  actorUserId: number | null;
  approvedByUserId?: number | null;
  idempotencyKey?: string | null;
  isAutoGenerated?: boolean;
  allowControlAccounts?: boolean;
  status?: JournalStatus;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Core transactional double-entry engine.
 * - Rejects unbalanced, negative, dual-sided, inactive, header, or unauthorized control lines
 * - Enforces financial period open/closed/locked locks
 * - Updates accounts.current_balance and party sub-ledgers atomically when status === 'posted'
 */
export async function createOrPostJournalEntryTx(
  conn: PoolConnection,
  input: PostJournalTxInput,
): Promise<{
  journalEntryId: number;
  entryNumber: string;
  status: JournalStatus;
  totalDebit: number;
  totalCredit: number;
  alreadyExisted: boolean;
}> {
  if (input.idempotencyKey) {
    const existing = await queryWithConnection<RowDataPacket[]>(
      conn,
      `SELECT id, entry_number, status, total_debit, total_credit
       FROM journal_entries WHERE idempotency_key = ? LIMIT 1`,
      [input.idempotencyKey],
    );
    if (existing.length > 0) {
      return {
        journalEntryId: Number(existing[0].id),
        entryNumber: String(existing[0].entry_number),
        status: String(existing[0].status) as JournalStatus,
        totalDebit: Number(existing[0].total_debit),
        totalCredit: Number(existing[0].total_credit),
        alreadyExisted: true,
      };
    }
  }

  const targetStatus: JournalStatus = input.status ?? 'posted';
  const entryDate = toIsoDate(input.entryDate);
  const transactionDate = toIsoDate(input.transactionDate ?? input.entryDate);

  // 1. Validate Financial Period lock
  const periodRows = await queryWithConnection<PeriodRow[]>(
    conn,
    `SELECT id, start_date, end_date, status FROM financial_periods ORDER BY start_date ASC`,
  );
  const spans: FinancialPeriodSpan[] = periodRows.map((r) => ({
    id: Number(r.id),
    startDate: toIsoDate(r.start_date),
    endDate: toIsoDate(r.end_date),
    status: r.status,
  }));
  const periodCheck = findPostingPeriodForDate(entryDate, spans);
  if (!periodCheck.allowed) {
    throw new AppError(
      periodCheck.reason || 'Financial period is closed or locked.',
      409,
      'FINANCIAL_PERIOD_LOCKED',
    );
  }

  // 2. Load & lock referenced GL accounts cleanly in deterministic order to avoid deadlocks
  const accountIds = Array.from(new Set(input.lines.map((l) => l.accountId))).sort((a, b) => a - b);
  if (accountIds.length === 0) {
    throw new AppError('Journal entry requires at least 2 valid account lines.', 422, 'EMPTY_JOURNAL_LINES');
  }
  const placeholders = accountIds.map(() => '?').join(',');
  const accountRows = await queryWithConnection<AccountRow[]>(
    conn,
    `SELECT id, account_code, account_subtype, normal_balance, current_balance, is_active, is_posting_allowed, is_control_account, parent_account_id
     FROM accounts WHERE id IN (${placeholders}) ORDER BY id ASC FOR UPDATE`,
    accountIds,
  );
  const metaMap = new Map<number, AccountRuleMeta>();
  const rowMap = new Map<number, AccountRow>();
  for (const r of accountRows) {
    const id = Number(r.id);
    rowMap.set(id, r);
    metaMap.set(id, {
      id,
      accountCode: r.account_code,
      isActive: Boolean(r.is_active),
      isPostingAllowed: Boolean(r.is_posting_allowed),
      isControlAccount: Boolean(r.is_control_account),
      parentAccountId: r.parent_account_id ? Number(r.parent_account_id) : null,
    });
  }

  const validation = validateJournalEntryLines(input.lines, metaMap, {
    allowControlAccounts: input.allowControlAccounts ?? true,
  });
  if (!validation.valid) {
    throw new AppError(validation.errors.join(' '), 422, 'INVALID_JOURNAL_ENTRY', {
      errors: validation.errors,
    });
  }

  const seqKey = voucherTypeToSequenceKey(input.voucherType);
  const entryNumber = await allocateNextDocumentNumber(conn, seqKey);

  const insertRes: ResultSetHeader = await executeWithConnection(
    conn,
    `INSERT INTO journal_entries (
      entry_number, voucher_type, idempotency_key, financial_period_id,
      entry_date, transaction_date, posting_date,
      source_type, source_module, source_id, reference_number,
      production_job_id, cost_center, description,
      total_debit, total_credit, status,
      created_by, approved_by, approved_at, posted_by, posted_at, is_auto_generated
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entryNumber,
      input.voucherType,
      input.idempotencyKey ?? null,
      periodCheck.periodId,
      entryDate,
      transactionDate,
      targetStatus === 'posted' ? entryDate : null,
      input.sourceType,
      input.sourceModule,
      input.sourceId ?? null,
      input.referenceNumber ?? null,
      input.productionJobId ?? null,
      input.costCenter ?? null,
      input.description.slice(0, 500),
      validation.totalDebit,
      validation.totalCredit,
      targetStatus,
      input.actorUserId,
      input.approvedByUserId ?? (targetStatus === 'posted' ? input.actorUserId : null),
      targetStatus === 'posted' ? new Date() : null,
      targetStatus === 'posted' ? input.actorUserId : null,
      new Date(),
      input.isAutoGenerated ? 1 : 0,
    ],
  );
  const journalEntryId = Number(insertRes.insertId);

  const insertedLineIds: number[] = [];
  for (let idx = 0; idx < input.lines.length; idx += 1) {
    const line = input.lines[idx];
    const dr = roundMoney(line.debitAmount);
    const cr = roundMoney(line.creditAmount);
    const lineRes = await executeWithConnection(
      conn,
      `INSERT INTO journal_entry_lines (
        journal_entry_id, account_id, line_order, debit_amount, credit_amount,
        memo, party_type, party_id, cost_center, production_job_id, order_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        journalEntryId,
        line.accountId,
        idx + 1,
        dr,
        cr,
        line.memo ? line.memo.slice(0, 255) : null,
        line.partyType ?? 'none',
        line.partyId ?? null,
        line.costCenter ?? input.costCenter ?? null,
        line.productionJobId ?? input.productionJobId ?? null,
        line.orderId ?? null,
      ],
    );
    insertedLineIds.push(Number(lineRes.insertId));
  }

  if (targetStatus === 'posted') {
    await applyPostedJournalImpactsTx(conn, {
      journalEntryId,
      entryNumber,
      entryDate,
      sourceType: input.sourceType,
      sourceId: input.sourceId ?? null,
      referenceNumber: input.referenceNumber ?? entryNumber,
      description: input.description,
      lines: input.lines,
      lineIds: insertedLineIds,
      rowMap,
    });
  }

  await writeAccountingAuditTx(conn, {
    journalEntryId,
    moduleKey: input.sourceModule,
    actionType: targetStatus === 'posted' ? 'JOURNAL_POSTED' : `JOURNAL_${targetStatus.toUpperCase()}`,
    entityType: 'journal_entries',
    entityId: journalEntryId,
    actorUserId: input.actorUserId,
    details: `${entryNumber} (${input.voucherType}) ${targetStatus} for ৳${validation.totalDebit.toFixed(2)} — ${input.description}`,
    ipAddress: input.ipAddress ?? null,
    userAgent: input.userAgent ?? null,
  });

  return {
    journalEntryId,
    entryNumber,
    status: targetStatus,
    totalDebit: validation.totalDebit,
    totalCredit: validation.totalCredit,
    alreadyExisted: false,
  };
}

export async function applyPostedJournalImpactsTx(
  conn: PoolConnection,
  params: {
    journalEntryId: number;
    entryNumber: string;
    entryDate: string;
    sourceType: string;
    sourceId: number | null;
    referenceNumber: string;
    description: string;
    lines: JournalLineInput[];
    lineIds: number[];
    rowMap: Map<number, AccountRow>;
  },
): Promise<void> {
  // Update GL account running balances
  const runningByAccount = new Map<number, number>();
  for (const [accId, row] of params.rowMap.entries()) {
    runningByAccount.set(accId, Number(row.current_balance || 0));
  }

  for (let i = 0; i < params.lines.length; i += 1) {
    const line = params.lines[i];
    const acc = params.rowMap.get(line.accountId);
    if (!acc) continue;
    const dr = roundMoney(line.debitAmount);
    const cr = roundMoney(line.creditAmount);
    const prevBal = runningByAccount.get(line.accountId) ?? Number(acc.current_balance || 0);
    const nextBal = applyNormalBalanceDelta({
      normalBalance: acc.normal_balance,
      currentBalance: prevBal,
      debitAmount: dr,
      creditAmount: cr,
    });
    runningByAccount.set(line.accountId, nextBal);

    await executeWithConnection(
      conn,
      `UPDATE accounts SET current_balance = ? WHERE id = ?`,
      [nextBal, line.accountId],
    );

    // Sync Customer Sub-Ledger on AR (1100 / receivable) or Customer Advances (2020) lines with party_type = 'customer'
    if (
      line.partyType === 'customer' &&
      line.partyId &&
      (acc.account_subtype === 'receivable' || acc.account_code === '1100' || acc.account_code === '2020')
    ) {
      const custRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, current_balance FROM customers WHERE id = ? FOR UPDATE`,
        [line.partyId],
      );
      if (custRows.length > 0) {
        const lastLedger = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT running_balance FROM customer_ledgers WHERE customer_id = ? ORDER BY id DESC LIMIT 1`,
          [line.partyId],
        );
        const prevCustBal =
          lastLedger.length > 0
            ? Number(lastLedger[0].running_balance)
            : Number(custRows[0].current_balance || 0);
        // Customer receivable convention: Debit increases customer owing (+), Credit reduces owing (-)
        const nextCustBal = roundMoney(new Decimal(prevCustBal).plus(dr).minus(cr));

        await executeWithConnection(
          conn,
          `INSERT INTO customer_ledgers (
            customer_id, journal_entry_id, journal_entry_line_id, entry_date,
            reference_type, reference_id, reference_number, order_id,
            debit_amount, credit_amount, running_balance, description
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            line.partyId,
            params.journalEntryId,
            params.lineIds[i] ?? null,
            params.entryDate,
            params.sourceType,
            params.sourceId,
            params.referenceNumber,
            line.orderId ?? null,
            dr,
            cr,
            nextCustBal,
            (line.memo || params.description).slice(0, 255),
          ],
        );

        await executeWithConnection(
          conn,
          `UPDATE customers SET current_balance = ? WHERE id = ?`,
          [nextCustBal, line.partyId],
        );
      }
    }

    // Sync Supplier Sub-Ledger on AP (2010 / payable) or Supplier Advances (1310) lines with party_type = 'supplier'
    if (
      line.partyType === 'supplier' &&
      line.partyId &&
      (acc.account_subtype === 'payable' || acc.account_code === '2010' || acc.account_code === '1310')
    ) {
      const suppRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, current_balance FROM suppliers WHERE id = ? FOR UPDATE`,
        [line.partyId],
      );
      if (suppRows.length > 0) {
        const lastLedger = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT running_balance FROM supplier_ledgers WHERE supplier_id = ? ORDER BY id DESC LIMIT 1`,
          [line.partyId],
        );
        const prevSuppBal =
          lastLedger.length > 0
            ? Number(lastLedger[0].running_balance)
            : Number(suppRows[0].current_balance || 0);
        // Supplier payable convention: Credit increases payable (+), Debit decreases payable (-)
        const nextSuppBal = roundMoney(new Decimal(prevSuppBal).plus(cr).minus(dr));

        await executeWithConnection(
          conn,
          `INSERT INTO supplier_ledgers (
            supplier_id, journal_entry_id, journal_entry_line_id, entry_date,
            reference_type, reference_id, reference_number,
            debit_amount, credit_amount, running_balance, description
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            line.partyId,
            params.journalEntryId,
            params.lineIds[i] ?? null,
            params.entryDate,
            params.sourceType,
            params.sourceId,
            params.referenceNumber,
            dr,
            cr,
            nextSuppBal,
            (line.memo || params.description).slice(0, 255),
          ],
        );

        await executeWithConnection(
          conn,
          `UPDATE suppliers SET current_balance = ? WHERE id = ?`,
          [nextSuppBal, line.partyId],
        );
      }
    }
  }
}

export async function reverseJournalEntryTx(
  conn: PoolConnection,
  params: {
    originalJournalEntryId: number;
    reversalDate?: string;
    reason: string;
    actorUserId: number;
    ipAddress?: string | null;
    userAgent?: string | null;
  },
): Promise<{ reversalJournalEntryId: number; reversalEntryNumber: string }> {
  const origRows = await queryWithConnection<RowDataPacket[]>(
    conn,
    `SELECT * FROM journal_entries WHERE id = ? FOR UPDATE`,
    [params.originalJournalEntryId],
  );
  if (origRows.length === 0) {
    throw new AppError('Journal entry not found.', 404, 'JOURNAL_NOT_FOUND');
  }
  const orig = origRows[0];
  if (orig.status !== 'posted') {
    throw new AppError(
      `Only posted journal entries can be reversed (current status: ${orig.status}).`,
      409,
      'JOURNAL_NOT_REVERSIBLE',
    );
  }
  if (orig.reversed_entry_id) {
    throw new AppError('This journal entry has already been reversed.', 409, 'JOURNAL_ALREADY_REVERSED');
  }

  const origLines = await queryWithConnection<RowDataPacket[]>(
    conn,
    `SELECT * FROM journal_entry_lines WHERE journal_entry_id = ? ORDER BY line_order ASC`,
    [params.originalJournalEntryId],
  );
  if (origLines.length < 2) {
    throw new AppError('Original journal lines missing; cannot reverse.', 500, 'CORRUPT_JOURNAL_LINES');
  }

  const flippedLines: JournalLineInput[] = origLines.map((l) => ({
    accountId: Number(l.account_id),
    debitAmount: Number(l.credit_amount || 0),
    creditAmount: Number(l.debit_amount || 0),
    memo: `Reversal of ${orig.entry_number}: ${l.memo || params.reason}`,
    partyType: (l.party_type || 'none') as JournalLineInput['partyType'],
    partyId: l.party_id ? Number(l.party_id) : null,
    costCenter: l.cost_center ? String(l.cost_center) : null,
    productionJobId: l.production_job_id ? Number(l.production_job_id) : null,
    orderId: l.order_id ? Number(l.order_id) : null,
  }));

  const revDate = toIsoDate(params.reversalDate ?? new Date());
  const posted = await createOrPostJournalEntryTx(conn, {
    voucherType: (orig.voucher_type || 'journal') as VoucherType,
    entryDate: revDate,
    sourceModule: String(orig.source_module || 'accounting'),
    sourceType: `${orig.source_type}_reversal`,
    sourceId: orig.source_id ? Number(orig.source_id) : params.originalJournalEntryId,
    referenceNumber: `REV-${orig.entry_number}`,
    productionJobId: orig.production_job_id ? Number(orig.production_job_id) : null,
    costCenter: orig.cost_center ? String(orig.cost_center) : null,
    description: `Reversal of ${orig.entry_number} — ${params.reason}`,
    lines: flippedLines,
    actorUserId: params.actorUserId,
    allowControlAccounts: true,
    isAutoGenerated: false,
    status: 'posted',
    ipAddress: params.ipAddress ?? null,
    userAgent: params.userAgent ?? null,
  });

  await executeWithConnection(
    conn,
    `UPDATE journal_entries SET status = 'reversed', reversed_entry_id = ? WHERE id = ?`,
    [posted.journalEntryId, params.originalJournalEntryId],
  );

  await writeAccountingAuditTx(conn, {
    journalEntryId: params.originalJournalEntryId,
    moduleKey: 'accounting',
    actionType: 'JOURNAL_REVERSED',
    entityType: 'journal_entries',
    entityId: params.originalJournalEntryId,
    actorUserId: params.actorUserId,
    details: `Reversed ${orig.entry_number} via ${posted.entryNumber}: ${params.reason}`,
    ipAddress: params.ipAddress ?? null,
    userAgent: params.userAgent ?? null,
  });

  return {
    reversalJournalEntryId: posted.journalEntryId,
    reversalEntryNumber: posted.entryNumber,
  };
}

export async function getEventMappingTx(
  conn: PoolConnection,
  eventKey: string,
): Promise<EventMappingRow | null> {
  const rows = await queryWithConnection<EventMappingRow[]>(
    conn,
    `SELECT * FROM accounting_event_mappings WHERE event_key = ? LIMIT 1`,
    [eventKey],
  );
  return rows[0] ?? null;
}

/**
 * Idempotent cross-module accounting event bridge.
 * Records every operational event in `accounting_events` and posts balanced double-entry journals
 * when mappings & required policies (e.g., inventory_valuation_method) are configured.
 */
export async function postAccountingEventTx(
  conn: PoolConnection,
  params: {
    eventKey: string;
    idempotencyKey: string;
    sourceModule: string;
    sourceType: string;
    sourceId: number;
    eventDate: string;
    amount: number;
    voucherType: VoucherType;
    referenceNumber: string;
    description: string;
    linesBuilder: (mapping: EventMappingRow) => JournalLineInput[];
    payload: Record<string, unknown>;
    actorUserId: number | null;
    productionJobId?: number | null;
    ipAddress?: string | null;
    userAgent?: string | null;
  },
): Promise<{
  eventId: number;
  status: 'posted' | 'unmapped' | 'failed' | 'ignored';
  journalEntryId: number | null;
  errorMessage?: string | null;
}> {
  const existing = await queryWithConnection<RowDataPacket[]>(
    conn,
    `SELECT id, status, journal_entry_id, error_message
     FROM accounting_events WHERE idempotency_key = ? LIMIT 1`,
    [params.idempotencyKey],
  );
  if (existing.length > 0 && existing[0].status === 'posted') {
    return {
      eventId: Number(existing[0].id),
      status: 'posted',
      journalEntryId: existing[0].journal_entry_id ? Number(existing[0].journal_entry_id) : null,
      errorMessage: null,
    };
  }

  const eventDate = toIsoDate(params.eventDate);
  const amt = roundMoney(params.amount);
  let eventId: number;

  if (existing.length > 0) {
    eventId = Number(existing[0].id);
    await executeWithConnection(
      conn,
      `UPDATE accounting_events SET retry_count = retry_count + 1, payload_json = ?, amount = ? WHERE id = ?`,
      [JSON.stringify(params.payload), amt, eventId],
    );
  } else {
    const ins = await executeWithConnection(
      conn,
      `INSERT INTO accounting_events (
        event_uuid, event_key, idempotency_key, source_module, source_type, source_id,
        event_date, amount, payload_json, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [
        crypto.randomUUID(),
        params.eventKey,
        params.idempotencyKey,
        params.sourceModule,
        params.sourceType,
        params.sourceId,
        eventDate,
        amt,
        JSON.stringify(params.payload),
        params.actorUserId,
      ],
    );
    eventId = Number(ins.insertId);
  }

  if (amt <= 0) {
    await executeWithConnection(
      conn,
      `UPDATE accounting_events SET status = 'ignored', error_message = ?, processed_at = NOW() WHERE id = ?`,
      ['Amount is 0.00 BDT; no GL posting required.', eventId],
    );
    return { eventId, status: 'ignored', journalEntryId: null, errorMessage: null };
  }

  const mapping = await getEventMappingTx(conn, params.eventKey);
  if (!mapping || !mapping.is_auto_post_enabled) {
    const msg = mapping
      ? `Auto-posting is disabled for event "${params.eventKey}".`
      : `Accounting event mapping "${params.eventKey}" is not configured.`;
    await executeWithConnection(
      conn,
      `UPDATE accounting_events SET status = 'unmapped', error_message = ?, processed_at = NOW() WHERE id = ?`,
      [msg, eventId],
    );
    return { eventId, status: 'unmapped', journalEntryId: null, errorMessage: msg };
  }

  if (mapping.requires_policy_config && mapping.policy_setting_key) {
    const policyVal = await getSettingValueTx(conn, mapping.policy_setting_key);
    if (!policyVal || policyVal === 'unconfigured') {
      const msg = `Required financial policy "${mapping.policy_setting_key}" is unconfigured. Configure it in Accounting Policies before posting ${params.eventKey}.`;
      await executeWithConnection(
        conn,
        `UPDATE accounting_events SET status = 'unmapped', error_message = ?, processed_at = NOW() WHERE id = ?`,
        [msg, eventId],
      );
      return { eventId, status: 'unmapped', journalEntryId: null, errorMessage: msg };
    }
  }

  try {
    const lines = params.linesBuilder(mapping);
    const posted = await createOrPostJournalEntryTx(conn, {
      voucherType: params.voucherType,
      entryDate: eventDate,
      sourceModule: params.sourceModule,
      sourceType: params.sourceType,
      sourceId: params.sourceId,
      referenceNumber: params.referenceNumber,
      productionJobId: params.productionJobId ?? null,
      description: params.description,
      lines,
      actorUserId: params.actorUserId,
      idempotencyKey: `evt:${params.idempotencyKey}`,
      isAutoGenerated: true,
      allowControlAccounts: true,
      status: 'posted',
      ipAddress: params.ipAddress ?? null,
      userAgent: params.userAgent ?? null,
    });

    await executeWithConnection(
      conn,
      `UPDATE accounting_events
       SET status = 'posted', journal_entry_id = ?, error_message = NULL, processed_at = NOW()
       WHERE id = ?`,
      [posted.journalEntryId, eventId],
    );

    return { eventId, status: 'posted', journalEntryId: posted.journalEntryId, errorMessage: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Accounting event posting failed.';
    await executeWithConnection(
      conn,
      `UPDATE accounting_events SET status = 'failed', error_message = ?, processed_at = NOW() WHERE id = ?`,
      [msg.slice(0, 500), eventId],
    );
    return { eventId, status: 'failed', journalEntryId: null, errorMessage: msg };
  }
}
