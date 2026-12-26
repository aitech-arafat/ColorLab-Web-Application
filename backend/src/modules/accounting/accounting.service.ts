import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { Decimal } from 'decimal.js';
import {
  executeStatement,
  executeWithConnection,
  queryRows,
  queryWithConnection,
  withTransaction,
} from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import { allocateNextDocumentNumber } from '../../utils/documentNumbering.js';
import { sanitizePlainText } from '../../utils/sanitizeText.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { deriveInvoicePaymentRollup } from '../payments/payments.pure.js';
import {
  applyPostedJournalImpactsTx,
  createOrPostJournalEntryTx,
  emitFinancialNotificationTx,
  getAccountByCodeTx,
  getSettingValueTx,
  postAccountingEventTx,
  reverseJournalEntryTx,
  syncPaymentAccountBalanceTx,
  toIsoDate,
  writeAccountingAuditTx,
} from './accounting.posting.js';
import { renderPrintableSalesInvoiceHtml, renderPrintableVoucherHtml } from './accounting.print.js';
import {
  checkPeriodOverlap,
  enforceMakerCheckerApproval,
  roundMoney,
  validateJournalEntryLines,
  wouldCreateAccountCycle,
} from './accounting.pure.js';
import { accountingReportsService } from './accounting.reports.js';
import type { FinancialPeriodSpan, JournalLineInput, VoucherType } from './accounting.types.js';

export interface FinanceActorMeta {
  actor: AuthContextData;
  ipAddress: string;
  userAgent: string;
}

export class AccountingService {
  async getOverview() {
    const [
      paymentAccounts,
      pendingPayments,
      invoiceStats,
      supplierStats,
      pendingJournals,
      unpostedEvents,
      pendingCheques,
      openPeriods,
      valuationRow,
    ] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT id, account_code, account_type, name_en, name_bn, current_balance, is_active
         FROM payment_accounts WHERE is_active = 1 ORDER BY id ASC`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total
         FROM payments WHERE status IN ('pending', 'submitted')`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT
          COUNT(*) AS total_count,
          COALESCE(SUM(CASE WHEN invoice_type = 'commercial' AND invoice_status IN ('issued', 'partially_paid', 'overdue') THEN due_amount ELSE 0 END), 0) AS ar_due,
          COALESCE(SUM(CASE WHEN invoice_type = 'commercial' AND invoice_status = 'overdue' THEN due_amount ELSE 0 END), 0) AS overdue_ar
         FROM sales_invoices`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT
          COALESCE(SUM(GREATEST(0, total_amount - COALESCE(paid_amount, 0) - COALESCE(credit_applied_amount, 0))), 0) AS ap_due,
          COUNT(CASE WHEN accounting_posting_status = 'pending_phase_12' THEN 1 END) AS pending_post_count
         FROM supplier_invoices WHERE approval_status = 'approved' AND status NOT IN ('paid', 'cancelled')`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM journal_entries WHERE status IN ('draft', 'pending_approval')`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM accounting_events WHERE status IN ('pending', 'unmapped', 'failed')`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total
         FROM cheques WHERE status IN ('received', 'issued', 'deposited', 'presented')`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT id, period_name, start_date, end_date, status FROM financial_periods ORDER BY start_date DESC LIMIT 5`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT setting_value FROM settings WHERE setting_key = 'inventory_valuation_method' LIMIT 1`,
      ),
    ]);

    const cashAndBankTotal = paymentAccounts.reduce(
      (sum, acc) => roundMoney(new Decimal(sum).plus(acc.current_balance || 0)),
      0,
    );

    const pnlMtd = await accountingReportsService.getProfitAndLoss({
      fromDate: `${new Date().toISOString().slice(0, 7)}-01`,
      toDate: new Date().toISOString().slice(0, 10),
    });

    return {
      currencyCode: 'BDT',
      cashAndBankTotal,
      paymentAccounts: paymentAccounts.map((a) => ({
        id: Number(a.id),
        accountCode: String(a.account_code),
        accountType: String(a.account_type),
        nameEn: String(a.name_en),
        nameBn: String(a.name_bn),
        currentBalance: roundMoney(a.current_balance || 0),
      })),
      pendingPaymentVerificationCount: Number(pendingPayments[0]?.cnt || 0),
      pendingPaymentVerificationAmount: roundMoney(pendingPayments[0]?.total || 0),
      accountsReceivableTotal: roundMoney(invoiceStats[0]?.ar_due || 0),
      overdueReceivableTotal: roundMoney(invoiceStats[0]?.overdue_ar || 0),
      accountsPayableTotal: roundMoney(supplierStats[0]?.ap_due || 0),
      pendingSupplierInvoicePostingCount: Number(supplierStats[0]?.pending_post_count || 0),
      pendingJournalApprovalsCount: Number(pendingJournals[0]?.cnt || 0),
      unpostedAccountingEventsCount: Number(unpostedEvents[0]?.cnt || 0),
      pendingChequesCount: Number(pendingCheques[0]?.cnt || 0),
      pendingChequesAmount: roundMoney(pendingCheques[0]?.total || 0),
      monthToDateRevenue: pnlMtd.totalRevenue,
      monthToDateDirectCost: pnlMtd.totalDirectCost,
      monthToDateOperatingExpense: pnlMtd.totalOperatingExpense,
      monthToDateNetProfit: pnlMtd.netProfit,
      inventoryValuationMethod: valuationRow[0]?.setting_value
        ? String(valuationRow[0].setting_value)
        : 'unconfigured',
      recentPeriods: openPeriods.map((p) => ({
        id: Number(p.id),
        periodName: String(p.period_name),
        startDate: toIsoDate(p.start_date),
        endDate: toIsoDate(p.end_date),
        status: String(p.status),
      })),
    };
  }

  // ==================== CHART OF ACCOUNTS ====================
  async getChartOfAccounts() {
    const [types, groups, accounts] = await Promise.all([
      queryRows<RowDataPacket[]>(`SELECT * FROM account_types ORDER BY id ASC`),
      queryRows<RowDataPacket[]>(
        `SELECT ag.*, atp.type_key FROM account_groups ag
         JOIN account_types atp ON atp.id = ag.account_type_id
         ORDER BY ag.sort_order ASC, ag.id ASC`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT a.*, ag.group_code, ag.name_en AS group_name_en, ag.name_bn AS group_name_bn, atp.type_key
         FROM accounts a
         JOIN account_groups ag ON ag.id = a.account_group_id
         JOIN account_types atp ON atp.id = ag.account_type_id
         ORDER BY a.account_code ASC`,
      ),
    ]);

    return {
      types: types.map((t) => ({
        id: Number(t.id),
        typeKey: String(t.type_key),
        nameEn: String(t.name_en),
        nameBn: String(t.name_bn),
        normalBalance: String(t.normal_balance),
      })),
      groups: groups.map((g) => ({
        id: Number(g.id),
        accountTypeId: Number(g.account_type_id),
        typeKey: String(g.type_key),
        parentGroupId: g.parent_group_id ? Number(g.parent_group_id) : null,
        groupCode: String(g.group_code),
        nameEn: String(g.name_en),
        nameBn: String(g.name_bn),
        sortOrder: Number(g.sort_order || 0),
        description: g.description ? String(g.description) : null,
      })),
      accounts: accounts.map((a) => ({
        id: Number(a.id),
        accountGroupId: Number(a.account_group_id),
        groupCode: String(a.group_code),
        groupNameEn: String(a.group_name_en),
        groupNameBn: String(a.group_name_bn),
        typeKey: String(a.type_key),
        parentAccountId: a.parent_account_id ? Number(a.parent_account_id) : null,
        accountCode: String(a.account_code),
        nameEn: String(a.name_en),
        nameBn: String(a.name_bn),
        accountSubtype: String(a.account_subtype),
        normalBalance: String(a.normal_balance),
        openingBalance: roundMoney(a.opening_balance || 0),
        currentBalance: roundMoney(a.current_balance || 0),
        isPostingAllowed: Boolean(a.is_posting_allowed),
        isControlAccount: Boolean(a.is_control_account),
        isSystemAccount: Boolean(a.is_system_account),
        isActive: Boolean(a.is_active),
        description: a.description ? String(a.description) : null,
      })),
    };
  }

  async createAccountGroup(
    meta: FinanceActorMeta,
    input: {
      accountTypeId: number;
      parentGroupId?: number | null;
      groupCode: string;
      nameEn: string;
      nameBn: string;
      sortOrder: number;
      description?: string | null;
    },
  ) {
    return withTransaction(async (conn) => {
      const res = await executeWithConnection(
        conn,
        `INSERT INTO account_groups (account_type_id, parent_group_id, group_code, name_en, name_bn, sort_order, description)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          input.accountTypeId,
          input.parentGroupId ?? null,
          input.groupCode.toUpperCase(),
          sanitizePlainText(input.nameEn, 120) || input.nameEn,
          sanitizePlainText(input.nameBn, 120) || input.nameBn,
          input.sortOrder,
          sanitizePlainText(input.description, 255),
        ],
      );
      const id = Number(res.insertId);
      await writeAccountingAuditTx(conn, {
        actionType: 'COA_GROUP_CREATED',
        entityType: 'account_groups',
        entityId: id,
        actorUserId: meta.actor.user.id,
        details: `Created COA group ${input.groupCode.toUpperCase()} (${input.nameEn})`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return { id };
    });
  }

  async createAccount(
    meta: FinanceActorMeta,
    input: {
      accountGroupId: number;
      parentAccountId?: number | null;
      accountCode: string;
      nameEn: string;
      nameBn: string;
      accountSubtype: string;
      normalBalance: 'debit' | 'credit';
      isPostingAllowed: boolean;
      isControlAccount: boolean;
      description?: string | null;
    },
  ) {
    return withTransaction(async (conn) => {
      const res = await executeWithConnection(
        conn,
        `INSERT INTO accounts (
          account_group_id, parent_account_id, account_code, name_en, name_bn,
          account_subtype, normal_balance, is_posting_allowed, is_control_account,
          description, is_system_account, is_active, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)`,
        [
          input.accountGroupId,
          input.parentAccountId ?? null,
          input.accountCode.trim(),
          sanitizePlainText(input.nameEn, 150) || input.nameEn,
          sanitizePlainText(input.nameBn, 150) || input.nameBn,
          input.accountSubtype,
          input.normalBalance,
          input.isPostingAllowed ? 1 : 0,
          input.isControlAccount ? 1 : 0,
          sanitizePlainText(input.description, 500),
          meta.actor.user.id,
        ],
      );
      const id = Number(res.insertId);
      await writeAccountingAuditTx(conn, {
        actionType: 'COA_ACCOUNT_CREATED',
        entityType: 'accounts',
        entityId: id,
        actorUserId: meta.actor.user.id,
        details: `Created GL account ${input.accountCode} (${input.nameEn})`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return { id };
    });
  }

  async updateAccount(
    meta: FinanceActorMeta,
    accountId: number,
    input: {
      accountGroupId?: number;
      parentAccountId?: number | null;
      nameEn?: string;
      nameBn?: string;
      isPostingAllowed?: boolean;
      isActive?: boolean;
      description?: string | null;
    },
  ) {
    return withTransaction(async (conn) => {
      const existing = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM accounts WHERE id = ? FOR UPDATE`,
        [accountId],
      );
      if (existing.length === 0) {
        throw new AppError('GL account not found.', 404, 'ACCOUNT_NOT_FOUND');
      }

      if (input.parentAccountId !== undefined) {
        const all = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, parent_account_id FROM accounts`,
        );
        const parentMap = new Map<number, number | null>();
        for (const row of all) {
          parentMap.set(Number(row.id), row.parent_account_id ? Number(row.parent_account_id) : null);
        }
        if (wouldCreateAccountCycle(accountId, input.parentAccountId, parentMap)) {
          throw new AppError(
            'Proposed parent account would create a circular hierarchy.',
            422,
            'COA_CYCLE_DETECTED',
          );
        }
      }

      if (input.isActive === false && Boolean(existing[0].is_system_account)) {
        throw new AppError(
          'Core system control accounts cannot be deactivated.',
          409,
          'SYSTEM_ACCOUNT_PROTECTED',
        );
      }

      const fields: string[] = [];
      const values: (string | number | null)[] = [];
      if (input.accountGroupId !== undefined) {
        fields.push('account_group_id = ?');
        values.push(input.accountGroupId);
      }
      if (input.parentAccountId !== undefined) {
        fields.push('parent_account_id = ?');
        values.push(input.parentAccountId);
      }
      if (input.nameEn !== undefined) {
        fields.push('name_en = ?');
        values.push(sanitizePlainText(input.nameEn, 150) || input.nameEn);
      }
      if (input.nameBn !== undefined) {
        fields.push('name_bn = ?');
        values.push(sanitizePlainText(input.nameBn, 150) || input.nameBn);
      }
      if (input.isPostingAllowed !== undefined) {
        fields.push('is_posting_allowed = ?');
        values.push(input.isPostingAllowed ? 1 : 0);
      }
      if (input.isActive !== undefined) {
        fields.push('is_active = ?');
        values.push(input.isActive ? 1 : 0);
      }
      if (input.description !== undefined) {
        fields.push('description = ?');
        values.push(sanitizePlainText(input.description, 500));
      }
      fields.push('updated_by = ?');
      values.push(meta.actor.user.id);
      values.push(accountId);

      await executeWithConnection(conn, `UPDATE accounts SET ${fields.join(', ')} WHERE id = ?`, values);

      await writeAccountingAuditTx(conn, {
        actionType: 'COA_ACCOUNT_UPDATED',
        entityType: 'accounts',
        entityId: accountId,
        actorUserId: meta.actor.user.id,
        details: `Updated GL account ${existing[0].account_code}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return { id: accountId, updated: true };
    });
  }

  // ==================== FINANCIAL PERIODS ====================
  async listFinancialPeriods() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT fp.*, u1.full_name AS closed_by_name, u2.full_name AS reopened_by_name
       FROM financial_periods fp
       LEFT JOIN users u1 ON u1.id = fp.closed_by
       LEFT JOIN users u2 ON u2.id = fp.reopened_by
       ORDER BY fp.start_date DESC`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      periodName: String(r.period_name),
      fiscalYearLabel: r.fiscal_year_label ? String(r.fiscal_year_label) : null,
      startDate: toIsoDate(r.start_date),
      endDate: toIsoDate(r.end_date),
      isYearEnd: Boolean(r.is_year_end),
      status: String(r.status),
      closedByName: r.closed_by_name ? String(r.closed_by_name) : null,
      closedAt: r.closed_at ? String(r.closed_at) : null,
      reopenedByName: r.reopened_by_name ? String(r.reopened_by_name) : null,
      reopenReason: r.reopen_reason ? String(r.reopen_reason) : null,
      closingJournalEntryId: r.closing_journal_entry_id ? Number(r.closing_journal_entry_id) : null,
    }));
  }

  async createFinancialPeriod(
    meta: FinanceActorMeta,
    input: {
      periodName: string;
      fiscalYearLabel?: string | null;
      startDate: string;
      endDate: string;
      isYearEnd: boolean;
    },
  ) {
    return withTransaction(async (conn) => {
      const existing = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, start_date, end_date, status FROM financial_periods FOR UPDATE`,
      );
      const spans: FinancialPeriodSpan[] = existing.map((e) => ({
        id: Number(e.id),
        startDate: toIsoDate(e.start_date),
        endDate: toIsoDate(e.end_date),
        status: e.status,
      }));
      const overlap = checkPeriodOverlap(input.startDate, input.endDate, spans);
      if (overlap) {
        throw new AppError(overlap, 422, 'PERIOD_OVERLAP');
      }

      const res = await executeWithConnection(
        conn,
        `INSERT INTO financial_periods (period_name, fiscal_year_label, start_date, end_date, is_year_end, status)
         VALUES (?, ?, ?, ?, ?, 'open')`,
        [
          sanitizePlainText(input.periodName, 80) || input.periodName,
          sanitizePlainText(input.fiscalYearLabel, 32),
          input.startDate,
          input.endDate,
          input.isYearEnd ? 1 : 0,
        ],
      );
      const id = Number(res.insertId);
      await writeAccountingAuditTx(conn, {
        actionType: 'PERIOD_CREATED',
        entityType: 'financial_periods',
        entityId: id,
        actorUserId: meta.actor.user.id,
        details: `Created period ${input.periodName} (${input.startDate} to ${input.endDate})`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return { id };
    });
  }

  async closeFinancialPeriod(
    meta: FinanceActorMeta,
    periodId: number,
    input: { postClosingEntry: boolean; notes?: string },
  ) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM financial_periods WHERE id = ? FOR UPDATE`,
        [periodId],
      );
      if (rows.length === 0) {
        throw new AppError('Financial period not found.', 404, 'PERIOD_NOT_FOUND');
      }
      const p = rows[0];
      if (p.status !== 'open') {
        throw new AppError(`Period is already ${p.status}.`, 409, 'PERIOD_NOT_OPEN');
      }

      const startDate = toIsoDate(p.start_date);
      const endDate = toIsoDate(p.end_date);

      // Block closing if pending approval journals exist in period
      const pending = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT COUNT(*) AS cnt FROM journal_entries
         WHERE status IN ('draft', 'pending_approval') AND entry_date >= ? AND entry_date <= ?`,
        [startDate, endDate],
      );
      if (Number(pending[0]?.cnt || 0) > 0) {
        throw new AppError(
          'Resolve or post all draft/pending approval journal entries in this period before closing.',
          409,
          'PENDING_JOURNALS_IN_PERIOD',
        );
      }

      let closingJournalEntryId: number | null = null;
      if (input.postClosingEntry) {
        const reAccount = await getAccountByCodeTx(conn, '3030');
        if (!reAccount) {
          throw new AppError('Retained Earnings account (3030) not found.', 500, 'RETAINED_EARNINGS_MISSING');
        }
        const pnlRows = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT a.id, a.account_code, a.normal_balance, atp.type_key,
            COALESCE(SUM(jel.debit_amount), 0) AS dr,
            COALESCE(SUM(jel.credit_amount), 0) AS cr
           FROM accounts a
           JOIN account_groups ag ON ag.id = a.account_group_id
           JOIN account_types atp ON atp.id = ag.account_type_id
           JOIN journal_entry_lines jel ON jel.account_id = a.id
           JOIN journal_entries je ON je.id = jel.journal_entry_id
           WHERE je.status = 'posted' AND je.entry_date >= ? AND je.entry_date <= ?
             AND atp.type_key IN ('income', 'expense')
           GROUP BY a.id, a.account_code, a.normal_balance, atp.type_key`,
          [startDate, endDate],
        );

        const closingLines: JournalLineInput[] = [];
        let netProfit = new Decimal(0);

        for (const r of pnlRows) {
          const dr = new Decimal(r.dr || 0);
          const cr = new Decimal(r.cr || 0);
          const netCrMinusDr = cr.minus(dr);
          if (netCrMinusDr.abs().lt('0.01')) continue;
          if (netCrMinusDr.gt(0)) {
            closingLines.push({
              accountId: Number(r.id),
              debitAmount: roundMoney(netCrMinusDr),
              creditAmount: 0,
              memo: `Period closing transfer (${p.period_name})`,
            });
            netProfit = netProfit.plus(netCrMinusDr);
          } else {
            closingLines.push({
              accountId: Number(r.id),
              debitAmount: 0,
              creditAmount: roundMoney(netCrMinusDr.abs()),
              memo: `Period closing transfer (${p.period_name})`,
            });
            netProfit = netProfit.plus(netCrMinusDr);
          }
        }

        if (closingLines.length > 0 && netProfit.abs().gte('0.01')) {
          closingLines.push({
            accountId: Number(reAccount.id),
            debitAmount: netProfit.lt(0) ? roundMoney(netProfit.abs()) : 0,
            creditAmount: netProfit.gt(0) ? roundMoney(netProfit) : 0,
            memo: `Net ${netProfit.gte(0) ? 'Profit' : 'Loss'} transferred to Retained Earnings`,
          });

          const posted = await createOrPostJournalEntryTx(conn, {
            voucherType: 'closing',
            entryDate: endDate,
            sourceModule: 'accounting',
            sourceType: 'period_closing',
            sourceId: periodId,
            referenceNumber: `CLOSE-${periodId}`,
            description: `Period closing entry for ${p.period_name} (${startDate}..${endDate})`,
            lines: closingLines,
            actorUserId: meta.actor.user.id,
            idempotencyKey: `period-close:${periodId}`,
            isAutoGenerated: true,
            allowControlAccounts: true,
            status: 'posted',
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          });
          closingJournalEntryId = posted.journalEntryId;
        }
      }

      await executeWithConnection(
        conn,
        `UPDATE financial_periods
         SET status = 'closed', closed_by = ?, closed_at = NOW(), closing_journal_entry_id = ?
         WHERE id = ?`,
        [meta.actor.user.id, closingJournalEntryId, periodId],
      );

      await writeAccountingAuditTx(conn, {
        journalEntryId: closingJournalEntryId,
        actionType: 'PERIOD_CLOSED',
        entityType: 'financial_periods',
        entityId: periodId,
        actorUserId: meta.actor.user.id,
        details: `Closed financial period ${p.period_name}${input.notes ? `: ${input.notes}` : ''}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return { id: periodId, status: 'closed', closingJournalEntryId };
    });
  }

  async lockFinancialPeriod(meta: FinanceActorMeta, periodId: number) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM financial_periods WHERE id = ? FOR UPDATE`,
        [periodId],
      );
      if (rows.length === 0) throw new AppError('Financial period not found.', 404, 'PERIOD_NOT_FOUND');
      await executeWithConnection(conn, `UPDATE financial_periods SET status = 'locked' WHERE id = ?`, [periodId]);
      await writeAccountingAuditTx(conn, {
        actionType: 'PERIOD_LOCKED',
        entityType: 'financial_periods',
        entityId: periodId,
        actorUserId: meta.actor.user.id,
        details: `Locked period ${rows[0].period_name}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return { id: periodId, status: 'locked' };
    });
  }

  async reopenFinancialPeriod(meta: FinanceActorMeta, periodId: number, reason: string) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM financial_periods WHERE id = ? FOR UPDATE`,
        [periodId],
      );
      if (rows.length === 0) throw new AppError('Financial period not found.', 404, 'PERIOD_NOT_FOUND');
      if (rows[0].status === 'locked' && !meta.actor.roles.includes('super_admin')) {
        throw new AppError(
          'Locked financial periods can only be reopened by a Super Admin.',
          403,
          'LOCKED_PERIOD_SUPER_ADMIN_ONLY',
        );
      }

      const cleanReason = sanitizePlainText(reason, 500) || reason;
      await executeWithConnection(
        conn,
        `UPDATE financial_periods
         SET status = 'open', reopened_by = ?, reopened_at = NOW(), reopen_reason = ?
         WHERE id = ?`,
        [meta.actor.user.id, cleanReason, periodId],
      );

      await writeAccountingAuditTx(conn, {
        actionType: 'PERIOD_REOPENED',
        entityType: 'financial_periods',
        entityId: periodId,
        actorUserId: meta.actor.user.id,
        details: `Reopened period ${rows[0].period_name}: ${cleanReason}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return { id: periodId, status: 'open' };
    });
  }

  // ==================== JOURNALS & VOUCHERS ====================
  async listJournalEntries(params: { status?: string; voucherType?: string; fromDate?: string; toDate?: string }) {
    const where: string[] = ['1=1'];
    const values: (string | number)[] = [];
    if (params.status) {
      where.push('je.status = ?');
      values.push(params.status);
    }
    if (params.voucherType) {
      where.push('je.voucher_type = ?');
      values.push(params.voucherType);
    }
    if (params.fromDate) {
      where.push('je.entry_date >= ?');
      values.push(params.fromDate);
    }
    if (params.toDate) {
      where.push('je.entry_date <= ?');
      values.push(params.toDate);
    }

    const rows = await queryRows<RowDataPacket[]>(
      `SELECT je.*, u1.full_name AS created_by_name, u2.full_name AS approved_by_name, u3.full_name AS posted_by_name
       FROM journal_entries je
       LEFT JOIN users u1 ON u1.id = je.created_by
       LEFT JOIN users u2 ON u2.id = je.approved_by
       LEFT JOIN users u3 ON u3.id = je.posted_by
       WHERE ${where.join(' AND ')}
       ORDER BY je.entry_date DESC, je.id DESC
       LIMIT 200`,
      values,
    );

    return rows.map((r) => ({
      id: Number(r.id),
      entryNumber: String(r.entry_number),
      voucherType: String(r.voucher_type),
      entryDate: toIsoDate(r.entry_date),
      sourceType: String(r.source_type),
      sourceModule: r.source_module ? String(r.source_module) : null,
      referenceNumber: r.reference_number ? String(r.reference_number) : null,
      description: String(r.description),
      totalDebit: roundMoney(r.total_debit || 0),
      totalCredit: roundMoney(r.total_credit || 0),
      status: String(r.status),
      reversedEntryId: r.reversed_entry_id ? Number(r.reversed_entry_id) : null,
      isAutoGenerated: Boolean(r.is_auto_generated),
      createdByName: r.created_by_name ? String(r.created_by_name) : null,
      approvedByName: r.approved_by_name ? String(r.approved_by_name) : null,
      postedByName: r.posted_by_name ? String(r.posted_by_name) : null,
      createdAt: String(r.created_at),
    }));
  }

  async getJournalEntryDetail(id: number) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT je.*, u1.full_name AS created_by_name, u2.full_name AS approved_by_name
       FROM journal_entries je
       LEFT JOIN users u1 ON u1.id = je.created_by
       LEFT JOIN users u2 ON u2.id = je.approved_by
       WHERE je.id = ? LIMIT 1`,
      [id],
    );
    if (rows.length === 0) throw new AppError('Journal entry not found.', 404, 'JOURNAL_NOT_FOUND');
    const je = rows[0];

    const lines = await queryRows<RowDataPacket[]>(
      `SELECT jel.*, a.account_code, a.name_en AS account_name_en, a.name_bn AS account_name_bn
       FROM journal_entry_lines jel
       JOIN accounts a ON a.id = jel.account_id
       WHERE jel.journal_entry_id = ?
       ORDER BY jel.line_order ASC`,
      [id],
    );

    return {
      id: Number(je.id),
      entryNumber: String(je.entry_number),
      voucherType: String(je.voucher_type),
      entryDate: toIsoDate(je.entry_date),
      status: String(je.status),
      sourceType: String(je.source_type),
      sourceModule: je.source_module ? String(je.source_module) : null,
      referenceNumber: je.reference_number ? String(je.reference_number) : null,
      description: String(je.description),
      totalDebit: roundMoney(je.total_debit || 0),
      totalCredit: roundMoney(je.total_credit || 0),
      reversedEntryId: je.reversed_entry_id ? Number(je.reversed_entry_id) : null,
      rejectionReason: je.rejection_reason ? String(je.rejection_reason) : null,
      createdByName: je.created_by_name ? String(je.created_by_name) : null,
      approvedByName: je.approved_by_name ? String(je.approved_by_name) : null,
      lines: lines.map((l) => ({
        id: Number(l.id),
        accountId: Number(l.account_id),
        accountCode: String(l.account_code),
        accountNameEn: String(l.account_name_en),
        accountNameBn: String(l.account_name_bn),
        debitAmount: roundMoney(l.debit_amount || 0),
        creditAmount: roundMoney(l.credit_amount || 0),
        memo: l.memo ? String(l.memo) : null,
        partyType: String(l.party_type),
        partyId: l.party_id ? Number(l.party_id) : null,
        orderId: l.order_id ? Number(l.order_id) : null,
        productionJobId: l.production_job_id ? Number(l.production_job_id) : null,
      })),
    };
  }

  async getPrintableVoucherHtml(id: number): Promise<string> {
    const detail = await this.getJournalEntryDetail(id);
    return renderPrintableVoucherHtml({
      entryNumber: detail.entryNumber,
      voucherType: detail.voucherType,
      entryDate: detail.entryDate,
      status: detail.status,
      referenceNumber: detail.referenceNumber,
      description: detail.description,
      totalDebit: detail.totalDebit,
      totalCredit: detail.totalCredit,
      lines: detail.lines,
    });
  }

  async createManualJournalEntry(
    meta: FinanceActorMeta,
    input: {
      voucherType: VoucherType;
      entryDate: string;
      transactionDate?: string;
      description: string;
      referenceNumber?: string | null;
      costCenter?: string | null;
      productionJobId?: number | null;
      submitAction: 'draft' | 'submit' | 'post';
      idempotencyKey?: string;
      lines: JournalLineInput[];
    },
  ) {
    return withTransaction(async (conn) => {
      const requireApprovalSetting = await getSettingValueTx(conn, 'require_journal_approval');
      const thresholdSetting = await getSettingValueTx(conn, 'journal_approval_threshold_bdt');
      const threshold = Number(thresholdSetting || 50000);
      const totalAmt = input.lines.reduce((s, l) => s + Number(l.debitAmount || 0), 0);

      const canPostDirect =
        meta.actor.roles.includes('super_admin') || meta.actor.permissions.includes('accounting.post');
      const requiresApproval =
        requireApprovalSetting === '1' ||
        (threshold > 0 && totalAmt >= threshold && !meta.actor.roles.includes('super_admin'));

      let targetStatus: 'draft' | 'pending_approval' | 'posted' = 'draft';
      if (input.submitAction === 'submit') {
        targetStatus = 'pending_approval';
      } else if (input.submitAction === 'post') {
        if (!canPostDirect) {
          throw new AppError(
            'You only have draft/submit permission; posting requires accounting.post.',
            403,
            'JOURNAL_POST_FORBIDDEN',
          );
        }
        targetStatus = requiresApproval ? 'pending_approval' : 'posted';
      }

      return createOrPostJournalEntryTx(conn, {
        voucherType: input.voucherType,
        entryDate: input.entryDate,
        transactionDate: input.transactionDate,
        sourceModule: 'accounting',
        sourceType: 'manual_journal',
        referenceNumber: sanitizePlainText(input.referenceNumber, 64),
        productionJobId: input.productionJobId ?? null,
        costCenter: sanitizePlainText(input.costCenter, 64),
        description: sanitizePlainText(input.description, 500) || input.description,
        lines: input.lines,
        actorUserId: meta.actor.user.id,
        idempotencyKey: input.idempotencyKey ?? null,
        isAutoGenerated: false,
        allowControlAccounts: meta.actor.roles.includes('super_admin'),
        status: targetStatus,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });
  }

  async approveAndPostJournal(meta: FinanceActorMeta, journalEntryId: number) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM journal_entries WHERE id = ? FOR UPDATE`,
        [journalEntryId],
      );
      if (rows.length === 0) throw new AppError('Journal entry not found.', 404, 'JOURNAL_NOT_FOUND');
      const je = rows[0];
      if (!['draft', 'pending_approval', 'approved'].includes(String(je.status))) {
        throw new AppError(`Journal entry in "${je.status}" status cannot be posted.`, 409, 'INVALID_JOURNAL_STATE');
      }

      const mc = enforceMakerCheckerApproval({
        createdByUserId: je.created_by ? Number(je.created_by) : null,
        approverUserId: meta.actor.user.id,
        allowSelfApproval: meta.actor.roles.includes('super_admin'),
      });
      if (!mc.ok) {
        throw new AppError(mc.error || 'Maker-checker approval failed.', 403, 'MAKER_CHECKER_VIOLATION');
      }

      const lineRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM journal_entry_lines WHERE journal_entry_id = ? ORDER BY line_order ASC`,
        [journalEntryId],
      );
      const lines: JournalLineInput[] = lineRows.map((l) => ({
        accountId: Number(l.account_id),
        debitAmount: Number(l.debit_amount || 0),
        creditAmount: Number(l.credit_amount || 0),
        memo: l.memo ? String(l.memo) : null,
        partyType: (l.party_type || 'none') as JournalLineInput['partyType'],
        partyId: l.party_id ? Number(l.party_id) : null,
        orderId: l.order_id ? Number(l.order_id) : null,
        productionJobId: l.production_job_id ? Number(l.production_job_id) : null,
      }));
      const lineIds = lineRows.map((l) => Number(l.id));

      const accountIds = Array.from(new Set(lines.map((l) => l.accountId))).sort((a, b) => a - b);
      const accRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, account_code, account_subtype, normal_balance, current_balance, is_active, is_posting_allowed, is_control_account, parent_account_id
         FROM accounts WHERE id IN (${accountIds.map(() => '?').join(',')}) ORDER BY id ASC FOR UPDATE`,
        accountIds,
      );
      const rowMap = new Map<number, any>();
      const metaMap = new Map<number, any>();
      for (const a of accRows) {
        const aid = Number(a.id);
        rowMap.set(aid, a);
        metaMap.set(aid, {
          id: aid,
          accountCode: String(a.account_code),
          isActive: Boolean(a.is_active),
          isPostingAllowed: Boolean(a.is_posting_allowed),
          isControlAccount: Boolean(a.is_control_account),
        });
      }

      const validation = validateJournalEntryLines(lines, metaMap, { allowControlAccounts: true });
      if (!validation.valid) {
        throw new AppError(validation.errors.join(' '), 422, 'INVALID_JOURNAL_ENTRY');
      }

      await applyPostedJournalImpactsTx(conn, {
        journalEntryId,
        entryNumber: String(je.entry_number),
        entryDate: toIsoDate(je.entry_date),
        sourceType: String(je.source_type),
        sourceId: je.source_id ? Number(je.source_id) : null,
        referenceNumber: String(je.reference_number || je.entry_number),
        description: String(je.description),
        lines,
        lineIds,
        rowMap,
      });

      await executeWithConnection(
        conn,
        `UPDATE journal_entries
         SET status = 'posted', approved_by = ?, approved_at = NOW(), posted_by = ?, posted_at = NOW(), posting_date = CURDATE()
         WHERE id = ?`,
        [meta.actor.user.id, meta.actor.user.id, journalEntryId],
      );

      await writeAccountingAuditTx(conn, {
        journalEntryId,
        actionType: 'JOURNAL_APPROVED_AND_POSTED',
        entityType: 'journal_entries',
        entityId: journalEntryId,
        actorUserId: meta.actor.user.id,
        details: `Approved and posted ${je.entry_number}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return { id: journalEntryId, entryNumber: String(je.entry_number), status: 'posted' };
    });
  }

  async rejectJournal(meta: FinanceActorMeta, journalEntryId: number, reason: string) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM journal_entries WHERE id = ? FOR UPDATE`,
        [journalEntryId],
      );
      if (rows.length === 0) throw new AppError('Journal entry not found.', 404, 'JOURNAL_NOT_FOUND');
      if (!['draft', 'pending_approval'].includes(String(rows[0].status))) {
        throw new AppError('Only draft or pending-approval journals can be rejected.', 409, 'INVALID_JOURNAL_STATE');
      }
      const clean = sanitizePlainText(reason, 500) || reason;
      await executeWithConnection(
        conn,
        `UPDATE journal_entries SET status = 'rejected', rejected_by = ?, rejection_reason = ? WHERE id = ?`,
        [meta.actor.user.id, clean, journalEntryId],
      );
      await writeAccountingAuditTx(conn, {
        journalEntryId,
        actionType: 'JOURNAL_REJECTED',
        entityType: 'journal_entries',
        entityId: journalEntryId,
        actorUserId: meta.actor.user.id,
        details: `Rejected ${rows[0].entry_number}: ${clean}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return { id: journalEntryId, status: 'rejected' };
    });
  }

  async reverseJournal(meta: FinanceActorMeta, journalEntryId: number, input: { reversalDate?: string; reason: string }) {
    return withTransaction((conn) =>
      reverseJournalEntryTx(conn, {
        originalJournalEntryId: journalEntryId,
        reversalDate: input.reversalDate,
        reason: sanitizePlainText(input.reason, 500) || input.reason,
        actorUserId: meta.actor.user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      }),
    );
  }

  // ==================== EVENT MAPPINGS & ACCOUNTING POLICIES ====================
  async getEventMappingsAndPolicies() {
    const [mappings, settings] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT m.*,
          d.account_code AS debit_code, d.name_en AS debit_name_en,
          c.account_code AS credit_code, c.name_en AS credit_name_en,
          t.account_code AS tax_code, t.name_en AS tax_name_en,
          cl.account_code AS clearing_code, cl.name_en AS clearing_name_en
         FROM accounting_event_mappings m
         LEFT JOIN accounts d ON d.id = m.debit_account_id
         LEFT JOIN accounts c ON c.id = m.credit_account_id
         LEFT JOIN accounts t ON t.id = m.tax_account_id
         LEFT JOIN accounts cl ON cl.id = m.clearing_account_id
         ORDER BY m.module_key ASC, m.id ASC`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT setting_key, setting_value FROM settings
         WHERE setting_group = 'accounting' OR setting_key = 'inventory_valuation_method'`,
      ),
    ]);

    const policyMap: Record<string, string> = {};
    for (const s of settings) {
      policyMap[String(s.setting_key)] = String(s.setting_value ?? '');
    }

    return {
      policies: {
        fiscalYearStartMonth: Number(policyMap.fiscal_year_start_month || 7),
        revenueRecognitionTrigger: policyMap.revenue_recognition_trigger || 'on_invoice_issue',
        cogsRecognitionTrigger: policyMap.cogs_recognition_trigger || 'on_production_completion',
        inventoryValuationMethod: policyMap.inventory_valuation_method || 'unconfigured',
        requireJournalApproval: policyMap.require_journal_approval === '1',
        journalApprovalThresholdBdt: Number(policyMap.journal_approval_threshold_bdt || 50000),
        expenseApprovalThresholdBdt: Number(policyMap.expense_approval_threshold_bdt || 10000),
        refundRequiresDualApproval: policyMap.refund_requires_dual_approval !== '0',
        backdatedPostingDaysLimit: Number(policyMap.backdated_posting_days_limit || 30),
        vatBinNumber: policyMap.vat_bin_number || '',
        tinNumber: policyMap.tin_number || '',
      },
      mappings: mappings.map((m) => ({
        id: Number(m.id),
        eventKey: String(m.event_key),
        moduleKey: String(m.module_key),
        nameEn: String(m.name_en),
        nameBn: String(m.name_bn),
        debitAccountId: m.debit_account_id ? Number(m.debit_account_id) : null,
        debitAccountLabel: m.debit_code ? `${m.debit_code} — ${m.debit_name_en}` : null,
        creditAccountId: m.credit_account_id ? Number(m.credit_account_id) : null,
        creditAccountLabel: m.credit_code ? `${m.credit_code} — ${m.credit_name_en}` : null,
        taxAccountId: m.tax_account_id ? Number(m.tax_account_id) : null,
        taxAccountLabel: m.tax_code ? `${m.tax_code} — ${m.tax_name_en}` : null,
        clearingAccountId: m.clearing_account_id ? Number(m.clearing_account_id) : null,
        clearingAccountLabel: m.clearing_code ? `${m.clearing_code} — ${m.clearing_name_en}` : null,
        isAutoPostEnabled: Boolean(m.is_auto_post_enabled),
        requiresPolicyConfig: Boolean(m.requires_policy_config),
        policySettingKey: m.policy_setting_key ? String(m.policy_setting_key) : null,
        notes: m.notes ? String(m.notes) : null,
      })),
    };
  }

  async updateEventMapping(
    meta: FinanceActorMeta,
    mappingId: number,
    input: {
      debitAccountId?: number | null;
      creditAccountId?: number | null;
      taxAccountId?: number | null;
      clearingAccountId?: number | null;
      isAutoPostEnabled?: boolean;
      notes?: string | null;
    },
  ) {
    return withTransaction(async (conn) => {
      const existing = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM accounting_event_mappings WHERE id = ? FOR UPDATE`,
        [mappingId],
      );
      if (existing.length === 0) {
        throw new AppError('Accounting event mapping not found.', 404, 'EVENT_MAPPING_NOT_FOUND');
      }

      const fields: string[] = [];
      const values: (string | number | null)[] = [];
      if (input.debitAccountId !== undefined) {
        fields.push('debit_account_id = ?');
        values.push(input.debitAccountId);
      }
      if (input.creditAccountId !== undefined) {
        fields.push('credit_account_id = ?');
        values.push(input.creditAccountId);
      }
      if (input.taxAccountId !== undefined) {
        fields.push('tax_account_id = ?');
        values.push(input.taxAccountId);
      }
      if (input.clearingAccountId !== undefined) {
        fields.push('clearing_account_id = ?');
        values.push(input.clearingAccountId);
      }
      if (input.isAutoPostEnabled !== undefined) {
        fields.push('is_auto_post_enabled = ?');
        values.push(input.isAutoPostEnabled ? 1 : 0);
      }
      if (input.notes !== undefined) {
        fields.push('notes = ?');
        values.push(sanitizePlainText(input.notes, 500));
      }
      fields.push('updated_by = ?');
      values.push(meta.actor.user.id, mappingId);

      await executeWithConnection(
        conn,
        `UPDATE accounting_event_mappings SET ${fields.join(', ')} WHERE id = ?`,
        values,
      );

      await writeAccountingAuditTx(conn, {
        actionType: 'EVENT_MAPPING_UPDATED',
        entityType: 'accounting_event_mappings',
        entityId: mappingId,
        actorUserId: meta.actor.user.id,
        details: `Updated event mapping ${existing[0].event_key}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return { id: mappingId, updated: true };
    });
  }

  async updateAccountingPolicies(meta: FinanceActorMeta, input: Record<string, unknown>) {
    const map: Record<string, { key: string; value: string; type: string; isPublic: number }> = {};
    if (input.fiscalYearStartMonth !== undefined) {
      map.fiscalYearStartMonth = {
        key: 'fiscal_year_start_month',
        value: String(input.fiscalYearStartMonth),
        type: 'number',
        isPublic: 0,
      };
    }
    if (input.revenueRecognitionTrigger !== undefined) {
      map.revenueRecognitionTrigger = {
        key: 'revenue_recognition_trigger',
        value: String(input.revenueRecognitionTrigger),
        type: 'string',
        isPublic: 0,
      };
    }
    if (input.cogsRecognitionTrigger !== undefined) {
      map.cogsRecognitionTrigger = {
        key: 'cogs_recognition_trigger',
        value: String(input.cogsRecognitionTrigger),
        type: 'string',
        isPublic: 0,
      };
    }
    if (input.requireJournalApproval !== undefined) {
      map.requireJournalApproval = {
        key: 'require_journal_approval',
        value: input.requireJournalApproval ? '1' : '0',
        type: 'boolean',
        isPublic: 0,
      };
    }
    if (input.journalApprovalThresholdBdt !== undefined) {
      map.journalApprovalThresholdBdt = {
        key: 'journal_approval_threshold_bdt',
        value: String(input.journalApprovalThresholdBdt),
        type: 'number',
        isPublic: 0,
      };
    }
    if (input.expenseApprovalThresholdBdt !== undefined) {
      map.expenseApprovalThresholdBdt = {
        key: 'expense_approval_threshold_bdt',
        value: String(input.expenseApprovalThresholdBdt),
        type: 'number',
        isPublic: 0,
      };
    }
    if (input.refundRequiresDualApproval !== undefined) {
      map.refundRequiresDualApproval = {
        key: 'refund_requires_dual_approval',
        value: input.refundRequiresDualApproval ? '1' : '0',
        type: 'boolean',
        isPublic: 0,
      };
    }
    if (input.backdatedPostingDaysLimit !== undefined) {
      map.backdatedPostingDaysLimit = {
        key: 'backdated_posting_days_limit',
        value: String(input.backdatedPostingDaysLimit),
        type: 'number',
        isPublic: 0,
      };
    }
    if (input.vatBinNumber !== undefined) {
      map.vatBinNumber = {
        key: 'vat_bin_number',
        value: sanitizePlainText(String(input.vatBinNumber), 64) || '',
        type: 'string',
        isPublic: 1,
      };
    }
    if (input.tinNumber !== undefined) {
      map.tinNumber = {
        key: 'tin_number',
        value: sanitizePlainText(String(input.tinNumber), 64) || '',
        type: 'string',
        isPublic: 1,
      };
    }

    return withTransaction(async (conn) => {
      for (const entry of Object.values(map)) {
        await executeWithConnection(
          conn,
          `INSERT INTO settings (setting_group, setting_key, setting_value, value_type, is_public)
           VALUES ('accounting', ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
          [entry.key, entry.value, entry.type, entry.isPublic],
        );
      }

      await writeAccountingAuditTx(conn, {
        actionType: 'ACCOUNTING_POLICIES_UPDATED',
        entityType: 'settings',
        actorUserId: meta.actor.user.id,
        details: `Updated accounting policies: ${Object.keys(map).join(', ')}`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return { updated: true };
    });
  }

  // ==================== SALES & PROFORMA INVOICES ====================
  async listSalesInvoices(params: {
    customerId?: number;
    orderId?: number;
    invoiceType?: string;
    invoiceStatus?: string;
  }) {
    const where: string[] = ['1=1'];
    const values: (string | number)[] = [];
    if (params.customerId) {
      where.push('si.customer_id = ?');
      values.push(params.customerId);
    }
    if (params.orderId) {
      where.push('si.order_id = ?');
      values.push(params.orderId);
    }
    if (params.invoiceType) {
      where.push('si.invoice_type = ?');
      values.push(params.invoiceType);
    }
    if (params.invoiceStatus) {
      where.push('si.invoice_status = ?');
      values.push(params.invoiceStatus);
    }

    const rows = await queryRows<RowDataPacket[]>(
      `SELECT si.*, o.order_number, o.customer_name_snapshot, c.customer_code, c.company_name
       FROM sales_invoices si
       JOIN orders o ON o.id = si.order_id
       LEFT JOIN customers c ON c.id = si.customer_id
       WHERE ${where.join(' AND ')}
       ORDER BY si.issue_date DESC, si.id DESC
       LIMIT 200`,
      values,
    );

    return rows.map((r) => ({
      id: Number(r.id),
      invoiceNumber: String(r.invoice_number),
      invoiceType: String(r.invoice_type) as 'proforma' | 'commercial',
      invoiceStatus: String(r.invoice_status),
      orderId: Number(r.order_id),
      orderNumber: String(r.order_number),
      customerId: r.customer_id ? Number(r.customer_id) : null,
      customerCode: r.customer_code ? String(r.customer_code) : null,
      customerName: String(r.customer_name_snapshot || 'Customer'),
      companyName: r.company_name ? String(r.company_name) : null,
      issueDate: toIsoDate(r.issue_date),
      dueDate: r.due_date ? toIsoDate(r.due_date) : null,
      subtotalAmount: roundMoney(r.subtotal_amount || 0),
      discountAmount: roundMoney(r.discount_amount || 0),
      deliveryCharge: roundMoney(r.delivery_charge || 0),
      taxAmount: roundMoney(r.tax_amount || 0),
      totalAmount: roundMoney(r.total_amount || 0),
      paidAmount: roundMoney(r.paid_amount || 0),
      creditNoteAmount: roundMoney(r.credit_note_amount || 0),
      dueAmount: roundMoney(r.due_amount || 0),
      journalEntryId: r.journal_entry_id ? Number(r.journal_entry_id) : null,
      createdAt: String(r.created_at),
    }));
  }

  async getSalesInvoiceDetail(invoiceId: number, restrictCustomerId?: number | null) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT si.*, o.order_number, o.customer_name_snapshot, o.customer_phone_snapshot,
              o.shipping_address_snapshot_json, c.company_name, c.customer_code
       FROM sales_invoices si
       JOIN orders o ON o.id = si.order_id
       LEFT JOIN customers c ON c.id = si.customer_id
       WHERE si.id = ? LIMIT 1`,
      [invoiceId],
    );
    if (rows.length === 0) throw new AppError('Sales invoice not found.', 404, 'INVOICE_NOT_FOUND');
    const inv = rows[0];
    if (restrictCustomerId && Number(inv.customer_id) !== restrictCustomerId) {
      throw new AppError('You do not have permission to view this invoice.', 403, 'FORBIDDEN_INVOICE_ACCESS');
    }

    const items = await queryRows<RowDataPacket[]>(
      `SELECT * FROM sales_invoice_items WHERE sales_invoice_id = ? ORDER BY id ASC`,
      [invoiceId],
    );

    return {
      id: Number(inv.id),
      invoiceNumber: String(inv.invoice_number),
      invoiceType: String(inv.invoice_type) as 'proforma' | 'commercial',
      invoiceStatus: String(inv.invoice_status),
      orderId: Number(inv.order_id),
      orderNumber: String(inv.order_number),
      customerId: inv.customer_id ? Number(inv.customer_id) : null,
      customerCode: inv.customer_code ? String(inv.customer_code) : null,
      customerName: String(inv.customer_name_snapshot || 'Customer'),
      customerCompany: inv.company_name ? String(inv.company_name) : null,
      customerPhone: inv.customer_phone_snapshot ? String(inv.customer_phone_snapshot) : null,
      issueDate: toIsoDate(inv.issue_date),
      dueDate: inv.due_date ? toIsoDate(inv.due_date) : null,
      subtotalAmount: roundMoney(inv.subtotal_amount || 0),
      discountAmount: roundMoney(inv.discount_amount || 0),
      deliveryCharge: roundMoney(inv.delivery_charge || 0),
      taxAmount: roundMoney(inv.tax_amount || 0),
      totalAmount: roundMoney(inv.total_amount || 0),
      paidAmount: roundMoney(inv.paid_amount || 0),
      creditNoteAmount: roundMoney(inv.credit_note_amount || 0),
      dueAmount: roundMoney(inv.due_amount || 0),
      notes: inv.notes ? String(inv.notes) : null,
      journalEntryId: inv.journal_entry_id ? Number(inv.journal_entry_id) : null,
      items: items.map((i) => ({
        id: Number(i.id),
        orderItemId: i.order_item_id ? Number(i.order_item_id) : null,
        descriptionEn: String(i.description_en),
        descriptionBn: i.description_bn ? String(i.description_bn) : null,
        quantity: Number(i.quantity),
        unitPrice: Number(i.unit_price),
        discountAmount: roundMoney(i.discount_amount || 0),
        taxRatePercent: Number(i.tax_rate_percent || 0),
        taxAmount: roundMoney(i.tax_amount || 0),
        lineTotal: roundMoney(i.line_total || 0),
      })),
    };
  }

  async getPrintableSalesInvoiceHtml(invoiceId: number, restrictCustomerId?: number | null) {
    const detail = await this.getSalesInvoiceDetail(invoiceId, restrictCustomerId);
    const settings = await queryRows<RowDataPacket[]>(
      `SELECT setting_key, setting_value FROM settings WHERE setting_key IN ('vat_bin_number', 'tin_number')`,
    );
    const sMap = new Map(settings.map((s) => [String(s.setting_key), String(s.setting_value || '')]));

    return renderPrintableSalesInvoiceHtml({
      invoiceNumber: detail.invoiceNumber,
      invoiceType: detail.invoiceType,
      invoiceStatus: detail.invoiceStatus,
      issueDate: detail.issueDate,
      dueDate: detail.dueDate,
      orderNumber: detail.orderNumber,
      customerName: detail.customerName,
      customerCompany: detail.customerCompany,
      customerPhone: detail.customerPhone,
      customerAddress: null,
      vatBinNumber: sMap.get('vat_bin_number') || null,
      tinNumber: sMap.get('tin_number') || null,
      items: detail.items,
      subtotalAmount: detail.subtotalAmount,
      discountAmount: detail.discountAmount,
      deliveryCharge: detail.deliveryCharge,
      taxAmount: detail.taxAmount,
      totalAmount: detail.totalAmount,
      paidAmount: detail.paidAmount,
      creditNoteAmount: detail.creditNoteAmount,
      dueAmount: detail.dueAmount,
      notes: detail.notes,
    });
  }

  async createSalesInvoice(
    meta: FinanceActorMeta,
    input: {
      orderId: number;
      invoiceType: 'proforma' | 'commercial';
      issueDate?: string;
      dueDate?: string | null;
      notes?: string | null;
      issueImmediately: boolean;
      items?: Array<{
        orderItemId?: number | null;
        descriptionEn: string;
        descriptionBn?: string | null;
        quantity: number;
        unitPrice: number;
        discountAmount: number;
        taxRatePercent: number;
      }>;
      discountAmount?: number;
      deliveryCharge?: number;
      taxAmount?: number;
    },
  ) {
    return withTransaction(async (conn) => {
      const orderRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT o.*, c.user_id AS customer_user_id, c.payment_due_days
         FROM orders o
         LEFT JOIN customers c ON c.id = o.customer_id
         WHERE o.id = ? FOR UPDATE`,
        [input.orderId],
      );
      if (orderRows.length === 0) throw new AppError('Order not found.', 404, 'ORDER_NOT_FOUND');
      const order = orderRows[0];

      let lineItems = input.items ?? [];
      if (lineItems.length === 0) {
        const orderItems = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, product_name_snapshot_en, product_name_snapshot_bn, quantity, unit_price, line_total
           FROM order_items WHERE order_id = ? ORDER BY id ASC`,
          [input.orderId],
        );
        lineItems = orderItems.map((oi) => ({
          orderItemId: Number(oi.id),
          descriptionEn: String(oi.product_name_snapshot_en || 'Commercial Printing Item'),
          descriptionBn: oi.product_name_snapshot_bn ? String(oi.product_name_snapshot_bn) : null,
          quantity: Number(oi.quantity || 1),
          unitPrice: Number(oi.unit_price || 0),
          discountAmount: 0,
          taxRatePercent: 0,
        }));
      }

      if (lineItems.length === 0) {
        throw new AppError('Cannot create invoice without at least one line item.', 422, 'EMPTY_INVOICE_ITEMS');
      }

      let subtotal = new Decimal(0);
      let itemsTax = new Decimal(0);
      const computedItems = lineItems.map((item) => {
        const gross = new Decimal(item.quantity).mul(item.unitPrice);
        const disc = new Decimal(item.discountAmount || 0);
        const taxable = Decimal.max(0, gross.minus(disc));
        const taxAmt = taxable.mul(item.taxRatePercent || 0).div(100);
        const lineTotal = taxable.plus(taxAmt);
        subtotal = subtotal.plus(taxable);
        itemsTax = itemsTax.plus(taxAmt);
        return {
          ...item,
          taxAmount: roundMoney(taxAmt),
          lineTotal: roundMoney(lineTotal),
        };
      });

      const discountAmount = roundMoney(
        input.discountAmount !== undefined ? input.discountAmount : Number(order.discount_amount || 0),
      );
      const deliveryCharge = roundMoney(
        input.deliveryCharge !== undefined ? input.deliveryCharge : Number(order.delivery_charge || 0),
      );
      const taxAmount = roundMoney(
        input.taxAmount !== undefined
          ? input.taxAmount
          : itemsTax.gt(0)
            ? itemsTax
            : Number(order.tax_amount || 0),
      );

      const totalAmount = roundMoney(
        Decimal.max(0, subtotal.minus(discountAmount)).plus(deliveryCharge).plus(taxAmount),
      );

      // Over-billing guard for commercial invoices against order total
      if (input.invoiceType === 'commercial') {
        const existingBilled = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT COALESCE(SUM(total_amount - credit_note_amount), 0) AS billed
           FROM sales_invoices
           WHERE order_id = ? AND invoice_type = 'commercial' AND invoice_status != 'cancelled'`,
          [input.orderId],
        );
        const alreadyBilled = new Decimal(existingBilled[0]?.billed || 0);
        const orderTotal = new Decimal(order.total_amount || 0);
        if (alreadyBilled.plus(totalAmount).gt(orderTotal.plus('0.05'))) {
          throw new AppError(
            `Commercial invoicing total ৳${alreadyBilled.plus(totalAmount).toFixed(2)} exceeds Order ${order.order_number} total ৳${orderTotal.toFixed(2)}.`,
            422,
            'INVOICE_OVERBILLING_BLOCKED',
          );
        }
      }

      const issueDate = toIsoDate(input.issueDate ?? new Date());
      let dueDate = input.dueDate ? toIsoDate(input.dueDate) : null;
      if (!dueDate && Number(order.payment_due_days || 0) > 0) {
        const d = new Date(`${issueDate}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + Number(order.payment_due_days));
        dueDate = d.toISOString().slice(0, 10);
      }

      const invoiceNumber = await allocateNextDocumentNumber(
        conn,
        input.invoiceType === 'proforma' ? 'proforma_invoice' : 'invoice',
      );

      const initialStatus = input.issueImmediately ? 'issued' : 'draft';
      const legacyStatus = initialStatus === 'issued' ? 'issued' : 'issued';

      const insRes = await executeWithConnection(
        conn,
        `INSERT INTO sales_invoices (
          invoice_number, invoice_type, order_id, customer_id, issue_date, due_date,
          subtotal_amount, discount_amount, delivery_charge, tax_amount, total_amount,
          paid_amount, credit_note_amount, due_amount, invoice_status, status,
          billing_snapshot_json, notes, created_by, approved_by, approved_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.00, 0.00, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invoiceNumber,
          input.invoiceType,
          input.orderId,
          order.customer_id ? Number(order.customer_id) : null,
          issueDate,
          dueDate,
          roundMoney(subtotal),
          discountAmount,
          deliveryCharge,
          taxAmount,
          totalAmount,
          totalAmount,
          initialStatus,
          legacyStatus,
          JSON.stringify({
            customerName: order.customer_name_snapshot,
            customerPhone: order.customer_phone_snapshot,
            orderNumber: order.order_number,
          }),
          sanitizePlainText(input.notes, 500),
          meta.actor.user.id,
          input.issueImmediately ? meta.actor.user.id : null,
          input.issueImmediately ? new Date() : null,
        ],
      );
      const invoiceId = Number(insRes.insertId);

      for (const item of computedItems) {
        await executeWithConnection(
          conn,
          `INSERT INTO sales_invoice_items (
            sales_invoice_id, order_item_id, description_en, description_bn,
            quantity, unit_price, discount_amount, tax_rate_percent, tax_amount, line_total
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            invoiceId,
            item.orderItemId ?? null,
            item.descriptionEn,
            item.descriptionBn ?? null,
            item.quantity,
            item.unitPrice,
            item.discountAmount,
            item.taxRatePercent,
            item.taxAmount,
            item.lineTotal,
          ],
        );
      }

      let journalEntryId: number | null = null;
      if (input.issueImmediately && input.invoiceType === 'commercial') {
        journalEntryId = await this.postSalesInvoiceJournalTx(conn, {
          invoiceId,
          invoiceNumber,
          orderId: input.orderId,
          customerId: order.customer_id ? Number(order.customer_id) : null,
          issueDate,
          netSalesAmount: roundMoney(Decimal.max(0, subtotal.minus(discountAmount))),
          deliveryCharge,
          taxAmount,
          totalAmount,
          meta,
        });
      }

      if (input.issueImmediately && order.customer_user_id) {
        await emitFinancialNotificationTx(conn, {
          recipientUserId: Number(order.customer_user_id),
          eventKey: input.invoiceType === 'proforma' ? 'proforma_invoice_issued' : 'sales_invoice_issued',
          titleEn: `${input.invoiceType === 'proforma' ? 'Proforma' : 'Invoice'} ${invoiceNumber} Issued`,
          titleBn: `ইনভয়েস ${invoiceNumber} ইস্যু করা হয়েছে`,
          bodyEn: `${invoiceNumber} for Order ${order.order_number} (৳${totalAmount.toFixed(2)}) is ready to view and print.`,
          bodyBn: `অর্ডার ${order.order_number}-এর জন্য ইনভয়েস ${invoiceNumber} (৳${totalAmount.toFixed(2)}) প্রস্তুত হয়েছে।`,
          referenceType: 'sales_invoice',
          referenceId: invoiceId,
        });
      }

      return { id: invoiceId, invoiceNumber, invoiceType: input.invoiceType, invoiceStatus: initialStatus, totalAmount, journalEntryId };
    });
  }

  private async postSalesInvoiceJournalTx(
    conn: PoolConnection,
    params: {
      invoiceId: number;
      invoiceNumber: string;
      orderId: number;
      customerId: number | null;
      issueDate: string;
      netSalesAmount: number;
      deliveryCharge: number;
      taxAmount: number;
      totalAmount: number;
      meta: FinanceActorMeta;
    },
  ): Promise<number | null> {
    const evt = await postAccountingEventTx(conn, {
      eventKey: 'sales_invoice_issued',
      idempotencyKey: `sales-invoice:${params.invoiceId}`,
      sourceModule: 'accounting',
      sourceType: 'sales_invoice',
      sourceId: params.invoiceId,
      eventDate: params.issueDate,
      amount: params.totalAmount,
      voucherType: 'sales',
      referenceNumber: params.invoiceNumber,
      description: `Commercial Sales Invoice ${params.invoiceNumber} issued`,
      payload: {
        invoiceId: params.invoiceId,
        invoiceNumber: params.invoiceNumber,
        orderId: params.orderId,
        totalAmount: params.totalAmount,
      },
      actorUserId: params.meta.actor.user.id,
      ipAddress: params.meta.ipAddress,
      userAgent: params.meta.userAgent,
      linesBuilder: (mapping) => {
        if (!mapping.debit_account_id || !mapping.credit_account_id) {
          throw new AppError('sales_invoice_issued mapping lacks debit/credit GL accounts.', 500, 'UNMAPPED_EVENT');
        }
        const lines: JournalLineInput[] = [
          {
            accountId: Number(mapping.debit_account_id),
            debitAmount: params.totalAmount,
            creditAmount: 0,
            memo: `Receivable for ${params.invoiceNumber}`,
            partyType: params.customerId ? 'customer' : 'none',
            partyId: params.customerId,
            orderId: params.orderId,
          },
        ];
        if (params.netSalesAmount > 0) {
          lines.push({
            accountId: Number(mapping.credit_account_id),
            debitAmount: 0,
            creditAmount: params.netSalesAmount,
            memo: `Commercial Printing Sales — ${params.invoiceNumber}`,
            orderId: params.orderId,
          });
        }
        if (params.deliveryCharge > 0) {
          lines.push({
            accountId: Number(mapping.clearing_account_id || mapping.credit_account_id),
            debitAmount: 0,
            creditAmount: params.deliveryCharge,
            memo: `Delivery charge recovery — ${params.invoiceNumber}`,
            orderId: params.orderId,
          });
        }
        if (params.taxAmount > 0) {
          lines.push({
            accountId: Number(mapping.tax_account_id || mapping.credit_account_id),
            debitAmount: 0,
            creditAmount: params.taxAmount,
            memo: `Output VAT/Tax — ${params.invoiceNumber}`,
            orderId: params.orderId,
          });
        }
        return lines;
      },
    });

    if (evt.journalEntryId) {
      await executeWithConnection(
        conn,
        `UPDATE sales_invoices SET journal_entry_id = ? WHERE id = ?`,
        [evt.journalEntryId, params.invoiceId],
      );
    }
    return evt.journalEntryId;
  }

  async issueDraftSalesInvoice(meta: FinanceActorMeta, invoiceId: number) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM sales_invoices WHERE id = ? FOR UPDATE`,
        [invoiceId],
      );
      if (rows.length === 0) throw new AppError('Sales invoice not found.', 404, 'INVOICE_NOT_FOUND');
      const inv = rows[0];
      if (!['draft', 'approved'].includes(String(inv.invoice_status))) {
        throw new AppError(`Invoice is already ${inv.invoice_status}.`, 409, 'INVOICE_ALREADY_ISSUED');
      }

      let journalEntryId: number | null = inv.journal_entry_id ? Number(inv.journal_entry_id) : null;
      if (inv.invoice_type === 'commercial' && !journalEntryId) {
        const netSales = roundMoney(
          Decimal.max(0, new Decimal(inv.subtotal_amount || 0).minus(inv.discount_amount || 0)),
        );
        journalEntryId = await this.postSalesInvoiceJournalTx(conn, {
          invoiceId,
          invoiceNumber: String(inv.invoice_number),
          orderId: Number(inv.order_id),
          customerId: inv.customer_id ? Number(inv.customer_id) : null,
          issueDate: toIsoDate(inv.issue_date),
          netSalesAmount: netSales,
          deliveryCharge: roundMoney(inv.delivery_charge || 0),
          taxAmount: roundMoney(inv.tax_amount || 0),
          totalAmount: roundMoney(inv.total_amount || 0),
          meta,
        });
      }

      await executeWithConnection(
        conn,
        `UPDATE sales_invoices
         SET invoice_status = 'issued', approved_by = COALESCE(approved_by, ?), approved_at = COALESCE(approved_at, NOW())
         WHERE id = ?`,
        [meta.actor.user.id, invoiceId],
      );

      return { id: invoiceId, invoiceStatus: 'issued', journalEntryId };
    });
  }

  async cancelSalesInvoice(meta: FinanceActorMeta, invoiceId: number, reason: string) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM sales_invoices WHERE id = ? FOR UPDATE`,
        [invoiceId],
      );
      if (rows.length === 0) throw new AppError('Sales invoice not found.', 404, 'INVOICE_NOT_FOUND');
      const inv = rows[0];
      if (Number(inv.paid_amount || 0) > 0) {
        throw new AppError(
          'Invoices with allocated payments cannot be cancelled directly; issue a Credit Note or Refund instead.',
          409,
          'INVOICE_HAS_PAYMENTS',
        );
      }

      if (inv.journal_entry_id) {
        await reverseJournalEntryTx(conn, {
          originalJournalEntryId: Number(inv.journal_entry_id),
          reason: `Invoice ${inv.invoice_number} cancelled: ${reason}`,
          actorUserId: meta.actor.user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });
      }

      await executeWithConnection(
        conn,
        `UPDATE sales_invoices
         SET invoice_status = 'cancelled', status = 'voided', due_amount = 0.00,
             cancelled_by = ?, cancelled_at = NOW(), cancellation_reason = ?
         WHERE id = ?`,
        [meta.actor.user.id, sanitizePlainText(reason, 500) || reason, invoiceId],
      );

      return { id: invoiceId, invoiceStatus: 'cancelled' };
    });
  }

  // ==================== CREDIT NOTES & DEBIT NOTES ====================
  async listCreditAndDebitNotes() {
    const [creditNotes, debitNotes] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT cn.*, si.invoice_number, c.display_name AS customer_name
         FROM credit_notes cn
         LEFT JOIN sales_invoices si ON si.id = cn.sales_invoice_id
         LEFT JOIN customers c ON c.id = cn.customer_id
         ORDER BY cn.issue_date DESC, cn.id DESC LIMIT 100`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT dn.*, si.invoice_number AS supplier_invoice_number, s.company_name AS supplier_name
         FROM debit_notes dn
         LEFT JOIN supplier_invoices si ON si.id = dn.supplier_invoice_id
         JOIN suppliers s ON s.id = dn.supplier_id
         ORDER BY dn.issue_date DESC, dn.id DESC LIMIT 100`,
      ),
    ]);

    return {
      creditNotes: creditNotes.map((r) => ({
        id: Number(r.id),
        creditNoteNumber: String(r.credit_note_number),
        salesInvoiceId: r.sales_invoice_id ? Number(r.sales_invoice_id) : null,
        invoiceNumber: r.invoice_number ? String(r.invoice_number) : null,
        customerId: r.customer_id ? Number(r.customer_id) : null,
        customerName: r.customer_name ? String(r.customer_name) : null,
        issueDate: toIsoDate(r.issue_date),
        amount: roundMoney(r.amount || 0),
        taxAmount: roundMoney(r.tax_amount || 0),
        totalAmount: roundMoney(r.total_amount || r.amount || 0),
        creditType: String(r.credit_type || 'invoice_adjustment'),
        status: String(r.status || 'posted'),
        reason: String(r.reason),
      })),
      debitNotes: debitNotes.map((r) => ({
        id: Number(r.id),
        debitNoteNumber: String(r.debit_note_number),
        supplierInvoiceId: r.supplier_invoice_id ? Number(r.supplier_invoice_id) : null,
        supplierInvoiceNumber: r.supplier_invoice_number ? String(r.supplier_invoice_number) : null,
        supplierId: Number(r.supplier_id),
        supplierName: String(r.supplier_name),
        issueDate: toIsoDate(r.issue_date),
        amount: roundMoney(r.amount || 0),
        taxAmount: roundMoney(r.tax_amount || 0),
        totalAmount: roundMoney(r.total_amount || r.amount || 0),
        status: String(r.status || 'posted'),
        reason: String(r.reason),
      })),
    };
  }

  async createCreditNote(
    meta: FinanceActorMeta,
    input: {
      salesInvoiceId?: number | null;
      orderId?: number | null;
      customerId: number;
      issueDate?: string;
      amount: number;
      taxAmount: number;
      creditType: 'invoice_adjustment' | 'sales_return' | 'overcharge' | 'refund_credit';
      reason: string;
    },
  ) {
    return withTransaction(async (conn) => {
      const issueDate = toIsoDate(input.issueDate ?? new Date());
      const totalAmount = roundMoney(new Decimal(input.amount).plus(input.taxAmount || 0));
      const creditNoteNumber = await allocateNextDocumentNumber(conn, 'credit_note');

      const ins = await executeWithConnection(
        conn,
        `INSERT INTO credit_notes (
          credit_note_number, sales_invoice_id, order_id, customer_id,
          issue_date, amount, tax_amount, total_amount, credit_type, reason,
          status, created_by, approved_by, approved_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'posted', ?, ?, NOW())`,
        [
          creditNoteNumber,
          input.salesInvoiceId ?? null,
          input.orderId ?? null,
          input.customerId,
          issueDate,
          roundMoney(input.amount),
          roundMoney(input.taxAmount || 0),
          totalAmount,
          input.creditType,
          sanitizePlainText(input.reason, 500) || input.reason,
          meta.actor.user.id,
          meta.actor.user.id,
        ],
      );
      const cnId = Number(ins.insertId);

      const evt = await postAccountingEventTx(conn, {
        eventKey: 'customer_credit_note_posted',
        idempotencyKey: `credit-note:${cnId}`,
        sourceModule: 'accounting',
        sourceType: 'credit_note',
        sourceId: cnId,
        eventDate: issueDate,
        amount: totalAmount,
        voucherType: 'credit_note',
        referenceNumber: creditNoteNumber,
        description: `Customer Credit Note ${creditNoteNumber}: ${input.reason}`,
        payload: { creditNoteId: cnId, totalAmount, customerId: input.customerId },
        actorUserId: meta.actor.user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        linesBuilder: (mapping) => {
          const lines: JournalLineInput[] = [
            {
              accountId: Number(mapping.debit_account_id),
              debitAmount: roundMoney(input.amount),
              creditAmount: 0,
              memo: `Sales return/allowance — ${creditNoteNumber}`,
              orderId: input.orderId ?? null,
            },
          ];
          if (input.taxAmount > 0 && mapping.tax_account_id) {
            lines.push({
              accountId: Number(mapping.tax_account_id),
              debitAmount: roundMoney(input.taxAmount),
              creditAmount: 0,
              memo: `Output VAT reversal — ${creditNoteNumber}`,
            });
          }
          lines.push({
            accountId: Number(mapping.credit_account_id),
            debitAmount: 0,
            creditAmount: totalAmount,
            memo: `AR Credit Note ${creditNoteNumber}`,
            partyType: 'customer',
            partyId: input.customerId,
            orderId: input.orderId ?? null,
          });
          return lines;
        },
      });

      if (evt.journalEntryId) {
        await executeWithConnection(
          conn,
          `UPDATE credit_notes SET journal_entry_id = ? WHERE id = ?`,
          [evt.journalEntryId, cnId],
        );
      }

      if (input.salesInvoiceId) {
        const invRows = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT total_amount, paid_amount, credit_note_amount, due_date FROM sales_invoices WHERE id = ? FOR UPDATE`,
          [input.salesInvoiceId],
        );
        if (invRows.length > 0) {
          const inv = invRows[0];
          const nextCredit = roundMoney(new Decimal(inv.credit_note_amount || 0).plus(totalAmount));
          const rollup = deriveInvoicePaymentRollup({
            invoiceTotalAmount: Number(inv.total_amount || 0),
            paidAmount: Number(inv.paid_amount || 0),
            creditNoteAmount: nextCredit,
            dueDateIso: inv.due_date ? toIsoDate(inv.due_date) : null,
            asOfDateIso: issueDate,
          });
          await executeWithConnection(
            conn,
            `UPDATE sales_invoices SET credit_note_amount = ?, due_amount = ?, invoice_status = ? WHERE id = ?`,
            [rollup.creditNoteAmount, rollup.dueAmount, rollup.invoiceStatus, input.salesInvoiceId],
          );
        }
      }

      return { id: cnId, creditNoteNumber, totalAmount, journalEntryId: evt.journalEntryId };
    });
  }

  async createDebitNote(
    meta: FinanceActorMeta,
    input: {
      supplierInvoiceId?: number | null;
      purchaseOrderId?: number | null;
      purchaseReturnId?: number | null;
      supplierId: number;
      issueDate?: string;
      amount: number;
      taxAmount: number;
      reason: string;
    },
  ) {
    return withTransaction(async (conn) => {
      const issueDate = toIsoDate(input.issueDate ?? new Date());
      const totalAmount = roundMoney(new Decimal(input.amount).plus(input.taxAmount || 0));
      const debitNoteNumber = await allocateNextDocumentNumber(conn, 'debit_note');

      const ins = await executeWithConnection(
        conn,
        `INSERT INTO debit_notes (
          debit_note_number, supplier_invoice_id, purchase_order_id, purchase_return_id, supplier_id,
          issue_date, amount, tax_amount, total_amount, reason, status, created_by, approved_by, approved_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'posted', ?, ?, NOW())`,
        [
          debitNoteNumber,
          input.supplierInvoiceId ?? null,
          input.purchaseOrderId ?? null,
          input.purchaseReturnId ?? null,
          input.supplierId,
          issueDate,
          roundMoney(input.amount),
          roundMoney(input.taxAmount || 0),
          totalAmount,
          sanitizePlainText(input.reason, 500) || input.reason,
          meta.actor.user.id,
          meta.actor.user.id,
        ],
      );
      const dnId = Number(ins.insertId);

      const evt = await postAccountingEventTx(conn, {
        eventKey: 'purchase_return_debit_note',
        idempotencyKey: `debit-note:${dnId}`,
        sourceModule: 'accounting',
        sourceType: 'debit_note',
        sourceId: dnId,
        eventDate: issueDate,
        amount: totalAmount,
        voucherType: 'debit_note',
        referenceNumber: debitNoteNumber,
        description: `Supplier Debit Note ${debitNoteNumber}: ${input.reason}`,
        payload: { debitNoteId: dnId, supplierId: input.supplierId, totalAmount },
        actorUserId: meta.actor.user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        linesBuilder: (mapping) => [
          {
            accountId: Number(mapping.debit_account_id),
            debitAmount: totalAmount,
            creditAmount: 0,
            memo: `AP reduction — Debit Note ${debitNoteNumber}`,
            partyType: 'supplier',
            partyId: input.supplierId,
          },
          {
            accountId: Number(mapping.credit_account_id),
            debitAmount: 0,
            creditAmount: totalAmount,
            memo: `Inventory/purchase return credit — ${debitNoteNumber}`,
          },
        ],
      });

      if (evt.journalEntryId) {
        await executeWithConnection(
          conn,
          `UPDATE debit_notes SET journal_entry_id = ? WHERE id = ?`,
          [evt.journalEntryId, dnId],
        );
      }

      if (input.supplierInvoiceId) {
        await executeWithConnection(
          conn,
          `UPDATE supplier_invoices SET credit_applied_amount = COALESCE(credit_applied_amount, 0) + ? WHERE id = ?`,
          [totalAmount, input.supplierInvoiceId],
        );
      }

      if (input.purchaseReturnId) {
        await executeWithConnection(
          conn,
          `UPDATE purchase_returns SET debit_note_id = ?, status = 'credited' WHERE id = ?`,
          [dnId, input.purchaseReturnId],
        );
      }

      return { id: dnId, debitNoteNumber, totalAmount, journalEntryId: evt.journalEntryId };
    });
  }

  // ==================== EXPENSES & INCOME ====================
  async listExpensesAndCategories() {
    const [categories, expenses] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT ec.*, a.account_code, a.name_en AS account_name_en
         FROM expense_categories ec
         LEFT JOIN accounts a ON a.id = ec.default_account_id
         ORDER BY ec.name_en ASC`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT e.*, ec.name_en AS category_name_en, ec.name_bn AS category_name_bn,
                pa.name_en AS payment_account_name, u.full_name AS recorded_by_name
         FROM expenses e
         JOIN expense_categories ec ON ec.id = e.expense_category_id
         LEFT JOIN payment_accounts pa ON pa.id = e.payment_account_id
         LEFT JOIN users u ON u.id = e.recorded_by
         ORDER BY e.expense_date DESC, e.id DESC LIMIT 150`,
      ),
    ]);

    return {
      categories: categories.map((c) => ({
        id: Number(c.id),
        code: String(c.code),
        nameEn: String(c.name_en),
        nameBn: String(c.name_bn),
        defaultAccountId: c.default_account_id ? Number(c.default_account_id) : null,
        accountLabel: c.account_code ? `${c.account_code} — ${c.account_name_en}` : null,
        isActive: Boolean(c.is_active),
      })),
      expenses: expenses.map((e) => ({
        id: Number(e.id),
        expenseNumber: String(e.expense_number),
        expenseCategoryId: Number(e.expense_category_id),
        categoryNameEn: String(e.category_name_en),
        categoryNameBn: String(e.category_name_bn),
        paymentAccountName: e.payment_account_name ? String(e.payment_account_name) : null,
        expenseDate: toIsoDate(e.expense_date),
        amount: roundMoney(e.amount || 0),
        taxAmount: roundMoney(e.tax_amount || 0),
        totalAmount: roundMoney(e.total_amount || e.amount || 0),
        payeeName: e.payee_name ? String(e.payee_name) : null,
        referenceNo: e.reference_no ? String(e.reference_no) : null,
        status: String(e.status || 'posted'),
        notes: e.notes ? String(e.notes) : null,
        recordedByName: e.recorded_by_name ? String(e.recorded_by_name) : null,
      })),
    };
  }

  async createExpenseCategory(
    meta: FinanceActorMeta,
    input: { code: string; nameEn: string; nameBn: string; defaultAccountId?: number | null },
  ) {
    const res = await executeStatement(
      `INSERT INTO expense_categories (code, name_en, name_bn, default_account_id, is_active) VALUES (?, ?, ?, ?, 1)`,
      [
        input.code.toLowerCase(),
        sanitizePlainText(input.nameEn, 120) || input.nameEn,
        sanitizePlainText(input.nameBn, 120) || input.nameBn,
        input.defaultAccountId ?? null,
      ],
    );
    return { id: Number(res.insertId), createdBy: meta.actor.user.id };
  }

  async createExpense(
    meta: FinanceActorMeta,
    input: {
      expenseCategoryId: number;
      paymentAccountId: number;
      expenseDate: string;
      amount: number;
      taxAmount: number;
      payeeName?: string | null;
      supplierId?: number | null;
      productionJobId?: number | null;
      orderId?: number | null;
      referenceNo?: string | null;
      notes?: string | null;
    },
  ) {
    return withTransaction(async (conn) => {
      const catRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM expense_categories WHERE id = ? LIMIT 1`,
        [input.expenseCategoryId],
      );
      if (catRows.length === 0) throw new AppError('Expense category not found.', 404, 'EXPENSE_CATEGORY_NOT_FOUND');

      const payAccRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, gl_account_id, name_en FROM payment_accounts WHERE id = ? FOR UPDATE`,
        [input.paymentAccountId],
      );
      if (payAccRows.length === 0) throw new AppError('Payment account not found.', 404, 'PAYMENT_ACCOUNT_NOT_FOUND');

      const expenseGlId = catRows[0].default_account_id
        ? Number(catRows[0].default_account_id)
        : Number((await getAccountByCodeTx(conn, '5100'))?.id || 0);
      if (!expenseGlId) throw new AppError('Expense GL account not configured.', 500, 'EXPENSE_GL_MISSING');

      const totalAmount = roundMoney(new Decimal(input.amount).plus(input.taxAmount || 0));
      const threshold = Number((await getSettingValueTx(conn, 'expense_approval_threshold_bdt')) || 10000);
      const needsApproval =
        threshold > 0 &&
        totalAmount >= threshold &&
        !meta.actor.roles.includes('super_admin') &&
        !meta.actor.permissions.includes('accounting.approve_journal');

      const expenseNumber = await allocateNextDocumentNumber(conn, 'expense');
      const status = needsApproval ? 'pending_approval' : 'posted';

      const ins = await executeWithConnection(
        conn,
        `INSERT INTO expenses (
          expense_number, expense_category_id, paid_from_account_id, payment_account_id,
          expense_date, amount, tax_amount, total_amount, payee_name, supplier_id,
          production_job_id, order_id, reference_no, notes, status, recorded_by, approved_by, approved_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          expenseNumber,
          input.expenseCategoryId,
          Number(payAccRows[0].gl_account_id),
          input.paymentAccountId,
          input.expenseDate,
          roundMoney(input.amount),
          roundMoney(input.taxAmount || 0),
          totalAmount,
          sanitizePlainText(input.payeeName, 150),
          input.supplierId ?? null,
          input.productionJobId ?? null,
          input.orderId ?? null,
          sanitizePlainText(input.referenceNo, 120),
          sanitizePlainText(input.notes, 500),
          status,
          meta.actor.user.id,
          status === 'posted' ? meta.actor.user.id : null,
          status === 'posted' ? new Date() : null,
        ],
      );
      const expenseId = Number(ins.insertId);

      let journalEntryId: number | null = null;
      if (status === 'posted') {
        const posted = await this.postExpenseJournalTx(conn, {
          expenseId,
          expenseNumber,
          expenseDate: input.expenseDate,
          expenseGlId,
          payFromGlId: Number(payAccRows[0].gl_account_id),
          paymentAccountId: input.paymentAccountId,
          amount: roundMoney(input.amount),
          taxAmount: roundMoney(input.taxAmount || 0),
          totalAmount,
          categoryName: String(catRows[0].name_en),
          payeeName: input.payeeName ?? null,
          productionJobId: input.productionJobId ?? null,
          orderId: input.orderId ?? null,
          meta,
        });
        journalEntryId = posted.journalEntryId;
      }

      return { id: expenseId, expenseNumber, status, totalAmount, journalEntryId };
    });
  }

  private async postExpenseJournalTx(
    conn: PoolConnection,
    params: {
      expenseId: number;
      expenseNumber: string;
      expenseDate: string;
      expenseGlId: number;
      payFromGlId: number;
      paymentAccountId: number;
      amount: number;
      taxAmount: number;
      totalAmount: number;
      categoryName: string;
      payeeName: string | null;
      productionJobId: number | null;
      orderId: number | null;
      meta: FinanceActorMeta;
    },
  ) {
    const lines: JournalLineInput[] = [
      {
        accountId: params.expenseGlId,
        debitAmount: params.amount,
        creditAmount: 0,
        memo: `${params.categoryName}${params.payeeName ? ` — ${params.payeeName}` : ''}`,
        productionJobId: params.productionJobId,
        orderId: params.orderId,
      },
    ];
    if (params.taxAmount > 0) {
      const inputTax = await getAccountByCodeTx(conn, '1320');
      lines.push({
        accountId: inputTax ? Number(inputTax.id) : params.expenseGlId,
        debitAmount: params.taxAmount,
        creditAmount: 0,
        memo: `Input tax on ${params.expenseNumber}`,
      });
    }
    lines.push({
      accountId: params.payFromGlId,
      debitAmount: 0,
      creditAmount: params.totalAmount,
      memo: `Disbursement for ${params.expenseNumber}`,
    });

    const posted = await createOrPostJournalEntryTx(conn, {
      voucherType: 'payment',
      entryDate: params.expenseDate,
      sourceModule: 'accounting',
      sourceType: 'expense',
      sourceId: params.expenseId,
      referenceNumber: params.expenseNumber,
      productionJobId: params.productionJobId,
      description: `Expense ${params.expenseNumber} (${params.categoryName})`,
      lines,
      actorUserId: params.meta.actor.user.id,
      idempotencyKey: `expense:${params.expenseId}`,
      isAutoGenerated: true,
      allowControlAccounts: true,
      status: 'posted',
      ipAddress: params.meta.ipAddress,
      userAgent: params.meta.userAgent,
    });

    await executeWithConnection(
      conn,
      `UPDATE expenses SET journal_entry_id = ?, status = 'posted' WHERE id = ?`,
      [posted.journalEntryId, params.expenseId],
    );
    await syncPaymentAccountBalanceTx(conn, params.paymentAccountId, -params.totalAmount);
    return posted;
  }

  async approveExpense(meta: FinanceActorMeta, expenseId: number) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT e.*, ec.name_en AS category_name, ec.default_account_id
         FROM expenses e
         JOIN expense_categories ec ON ec.id = e.expense_category_id
         WHERE e.id = ? FOR UPDATE`,
        [expenseId],
      );
      if (rows.length === 0) throw new AppError('Expense entry not found.', 404, 'EXPENSE_NOT_FOUND');
      const e = rows[0];
      if (e.status !== 'pending_approval') {
        throw new AppError(`Expense is already ${e.status}.`, 409, 'INVALID_EXPENSE_STATE');
      }
      const mc = enforceMakerCheckerApproval({
        createdByUserId: e.recorded_by ? Number(e.recorded_by) : null,
        approverUserId: meta.actor.user.id,
        allowSelfApproval: meta.actor.roles.includes('super_admin'),
      });
      if (!mc.ok) throw new AppError(mc.error!, 403, 'MAKER_CHECKER_VIOLATION');

      const expenseGlId = e.default_account_id
        ? Number(e.default_account_id)
        : Number((await getAccountByCodeTx(conn, '5100'))?.id || 0);
      const posted = await this.postExpenseJournalTx(conn, {
        expenseId,
        expenseNumber: String(e.expense_number),
        expenseDate: toIsoDate(e.expense_date),
        expenseGlId,
        payFromGlId: Number(e.paid_from_account_id),
        paymentAccountId: Number(e.payment_account_id),
        amount: roundMoney(e.amount || 0),
        taxAmount: roundMoney(e.tax_amount || 0),
        totalAmount: roundMoney(e.total_amount || e.amount || 0),
        categoryName: String(e.category_name),
        payeeName: e.payee_name ? String(e.payee_name) : null,
        productionJobId: e.production_job_id ? Number(e.production_job_id) : null,
        orderId: e.order_id ? Number(e.order_id) : null,
        meta,
      });

      await executeWithConnection(
        conn,
        `UPDATE expenses SET approved_by = ?, approved_at = NOW() WHERE id = ?`,
        [meta.actor.user.id, expenseId],
      );
      return { id: expenseId, status: 'posted', journalEntryId: posted.journalEntryId };
    });
  }

  async listIncomeEntries() {
    const [categories, entries] = await Promise.all([
      queryRows<RowDataPacket[]>(`SELECT * FROM income_categories WHERE is_active = 1 ORDER BY name_en ASC`),
      queryRows<RowDataPacket[]>(
        `SELECT i.*, a.account_code, a.name_en AS income_account_name, pa.name_en AS payment_account_name
         FROM income_entries i
         JOIN accounts a ON a.id = i.income_account_id
         LEFT JOIN payment_accounts pa ON pa.id = i.payment_account_id
         ORDER BY i.income_date DESC, i.id DESC LIMIT 150`,
      ),
    ]);

    return {
      categories: categories.map((c) => ({
        id: Number(c.id),
        code: String(c.code),
        nameEn: String(c.name_en),
        nameBn: String(c.name_bn),
        defaultAccountId: c.default_account_id ? Number(c.default_account_id) : null,
      })),
      entries: entries.map((e) => ({
        id: Number(e.id),
        incomeNumber: String(e.income_number),
        incomeDate: toIsoDate(e.income_date),
        amount: roundMoney(e.amount || 0),
        sourceDescription: String(e.source_description),
        incomeAccountLabel: `${e.account_code} — ${e.income_account_name}`,
        paymentAccountName: e.payment_account_name ? String(e.payment_account_name) : null,
        referenceNo: e.reference_no ? String(e.reference_no) : null,
        status: String(e.status || 'posted'),
      })),
    };
  }

  async createIncomeEntry(
    meta: FinanceActorMeta,
    input: {
      incomeCategoryId?: number | null;
      incomeAccountId: number;
      paymentAccountId: number;
      incomeDate: string;
      amount: number;
      sourceDescription: string;
      partyType: 'customer' | 'supplier' | 'other' | 'none';
      partyId?: number | null;
      referenceNo?: string | null;
      notes?: string | null;
    },
  ) {
    return withTransaction(async (conn) => {
      const payAccRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, gl_account_id FROM payment_accounts WHERE id = ? FOR UPDATE`,
        [input.paymentAccountId],
      );
      if (payAccRows.length === 0) throw new AppError('Payment account not found.', 404, 'PAYMENT_ACCOUNT_NOT_FOUND');

      const incomeNumber = await allocateNextDocumentNumber(conn, 'income');
      const amt = roundMoney(input.amount);

      const ins = await executeWithConnection(
        conn,
        `INSERT INTO income_entries (
          income_number, income_category_id, income_account_id, deposit_account_id, payment_account_id,
          income_date, amount, source_description, party_type, party_id, reference_no, notes, status, recorded_by, approved_by, approved_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'posted', ?, ?, NOW())`,
        [
          incomeNumber,
          input.incomeCategoryId ?? null,
          input.incomeAccountId,
          Number(payAccRows[0].gl_account_id),
          input.paymentAccountId,
          input.incomeDate,
          amt,
          sanitizePlainText(input.sourceDescription, 255) || input.sourceDescription,
          input.partyType,
          input.partyId ?? null,
          sanitizePlainText(input.referenceNo, 120),
          sanitizePlainText(input.notes, 500),
          meta.actor.user.id,
          meta.actor.user.id,
        ],
      );
      const incomeId = Number(ins.insertId);

      const posted = await createOrPostJournalEntryTx(conn, {
        voucherType: 'receipt',
        entryDate: input.incomeDate,
        sourceModule: 'accounting',
        sourceType: 'other_income',
        sourceId: incomeId,
        referenceNumber: incomeNumber,
        description: `Other Income ${incomeNumber}: ${input.sourceDescription}`,
        lines: [
          {
            accountId: Number(payAccRows[0].gl_account_id),
            debitAmount: amt,
            creditAmount: 0,
            memo: `Deposit from ${incomeNumber}`,
          },
          {
            accountId: input.incomeAccountId,
            debitAmount: 0,
            creditAmount: amt,
            memo: input.sourceDescription,
          },
        ],
        actorUserId: meta.actor.user.id,
        idempotencyKey: `income:${incomeId}`,
        isAutoGenerated: true,
        allowControlAccounts: true,
        status: 'posted',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      await executeWithConnection(conn, `UPDATE income_entries SET journal_entry_id = ? WHERE id = ?`, [
        posted.journalEntryId,
        incomeId,
      ]);
      await syncPaymentAccountBalanceTx(conn, input.paymentAccountId, amt);

      return { id: incomeId, incomeNumber, amount: amt, journalEntryId: posted.journalEntryId };
    });
  }

  // ==================== SUPPLIER PAYABLES & PURCHASE PAYMENTS ====================
  async listSupplierPayablesAndPayments() {
    const [invoices, payments] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT si.*, s.company_name AS supplier_name, s.supplier_code, po.po_number
         FROM supplier_invoices si
         JOIN suppliers s ON s.id = si.supplier_id
         LEFT JOIN purchase_orders po ON po.id = si.purchase_order_id
         ORDER BY si.invoice_date DESC, si.id DESC LIMIT 150`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT pp.*, s.company_name AS supplier_name, pa.name_en AS payment_account_name, po.po_number
         FROM purchase_payments pp
         JOIN suppliers s ON s.id = pp.supplier_id
         LEFT JOIN payment_accounts pa ON pa.id = pp.payment_account_id
         LEFT JOIN purchase_orders po ON po.id = pp.purchase_order_id
         ORDER BY pp.payment_date DESC, pp.id DESC LIMIT 150`,
      ),
    ]);

    return {
      supplierInvoices: invoices.map((i) => {
        const total = roundMoney(i.total_amount || 0);
        const paid = roundMoney(i.paid_amount || 0);
        const credit = roundMoney(i.credit_applied_amount || 0);
        return {
          id: Number(i.id),
          invoiceNumber: String(i.invoice_number),
          supplierId: Number(i.supplier_id),
          supplierCode: String(i.supplier_code),
          supplierName: String(i.supplier_name),
          purchaseOrderId: i.purchase_order_id ? Number(i.purchase_order_id) : null,
          poNumber: i.po_number ? String(i.po_number) : null,
          invoiceDate: toIsoDate(i.invoice_date),
          dueDate: i.due_date ? toIsoDate(i.due_date) : null,
          totalAmount: total,
          paidAmount: paid,
          creditAppliedAmount: credit,
          dueAmount: roundMoney(Decimal.max(0, new Decimal(total).minus(paid).minus(credit))),
          status: String(i.status),
          approvalStatus: String(i.approval_status),
          accountingPostingStatus: String(i.accounting_posting_status),
          journalEntryId: i.journal_entry_id ? Number(i.journal_entry_id) : null,
        };
      }),
      supplierPayments: payments.map((p) => ({
        id: Number(p.id),
        paymentNumber: String(p.payment_number),
        supplierId: Number(p.supplier_id),
        supplierName: String(p.supplier_name),
        poNumber: p.po_number ? String(p.po_number) : null,
        paymentAccountName: p.payment_account_name ? String(p.payment_account_name) : null,
        paymentDate: toIsoDate(p.payment_date),
        amount: roundMoney(p.amount || 0),
        isAdvance: Boolean(p.is_advance),
        referenceNo: p.reference_no ? String(p.reference_no) : null,
        status: String(p.status || 'posted'),
        journalEntryId: p.journal_entry_id ? Number(p.journal_entry_id) : null,
      })),
    };
  }

  async postApprovedSupplierInvoiceToGlTx(
    conn: PoolConnection,
    params: { supplierInvoiceId: number; meta: FinanceActorMeta },
  ) {
    const rows = await queryWithConnection<RowDataPacket[]>(
      conn,
      `SELECT * FROM supplier_invoices WHERE id = ? FOR UPDATE`,
      [params.supplierInvoiceId],
    );
    if (rows.length === 0) throw new AppError('Supplier invoice not found.', 404, 'SUPPLIER_INVOICE_NOT_FOUND');
    const inv = rows[0];
    if (inv.accounting_posting_status === 'posted' && inv.journal_entry_id) {
      return { journalEntryId: Number(inv.journal_entry_id), status: 'posted' as const };
    }

    const total = roundMoney(inv.total_amount || 0);
    const tax = roundMoney(inv.tax_amount || 0);
    const net = roundMoney(Decimal.max(0, new Decimal(total).minus(tax)));

    const evt = await postAccountingEventTx(conn, {
      eventKey: 'supplier_invoice_approved',
      idempotencyKey: `supplier-invoice:${params.supplierInvoiceId}`,
      sourceModule: 'purchase_management',
      sourceType: 'supplier_invoice',
      sourceId: params.supplierInvoiceId,
      eventDate: toIsoDate(inv.invoice_date),
      amount: total,
      voucherType: 'purchase',
      referenceNumber: String(inv.invoice_number),
      description: `Supplier Invoice ${inv.invoice_number} posted to Accounts Payable`,
      payload: { supplierInvoiceId: params.supplierInvoiceId, supplierId: Number(inv.supplier_id), total },
      actorUserId: params.meta.actor.user.id,
      ipAddress: params.meta.ipAddress,
      userAgent: params.meta.userAgent,
      linesBuilder: (mapping) => {
        const lines: JournalLineInput[] = [];
        if (net > 0) {
          lines.push({
            accountId: Number(mapping.debit_account_id),
            debitAmount: net,
            creditAmount: 0,
            memo: `GRNI / Accrued Purchase settlement — ${inv.invoice_number}`,
          });
        }
        if (tax > 0 && mapping.tax_account_id) {
          lines.push({
            accountId: Number(mapping.tax_account_id),
            debitAmount: tax,
            creditAmount: 0,
            memo: `Input Tax — ${inv.invoice_number}`,
          });
        }
        lines.push({
          accountId: Number(mapping.credit_account_id),
          debitAmount: 0,
          creditAmount: total,
          memo: `Accounts Payable — ${inv.invoice_number}`,
          partyType: 'supplier',
          partyId: Number(inv.supplier_id),
        });
        return lines;
      },
    });

    await executeWithConnection(
      conn,
      `UPDATE supplier_invoices SET accounting_posting_status = ?, journal_entry_id = ? WHERE id = ?`,
      [evt.status === 'posted' ? 'posted' : 'failed', evt.journalEntryId, params.supplierInvoiceId],
    );

    return { journalEntryId: evt.journalEntryId, status: evt.status };
  }

  async postSupplierInvoiceToGl(meta: FinanceActorMeta, supplierInvoiceId: number) {
    return withTransaction((conn) =>
      this.postApprovedSupplierInvoiceToGlTx(conn, { supplierInvoiceId, meta }),
    );
  }

  async createSupplierPayment(
    meta: FinanceActorMeta,
    input: {
      supplierId: number;
      purchaseOrderId?: number | null;
      paymentAccountId: number;
      paymentMethodId?: number | null;
      paymentDate?: string;
      amount: number;
      isAdvance: boolean;
      referenceNo?: string | null;
      notes?: string | null;
      idempotencyKey?: string;
      allocations: Array<{ supplierInvoiceId: number; allocatedAmount: number }>;
    },
  ) {
    return withTransaction(async (conn) => {
      if (input.idempotencyKey) {
        const dup = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, payment_number, amount, journal_entry_id FROM purchase_payments WHERE idempotency_key = ? LIMIT 1`,
          [input.idempotencyKey],
        );
        if (dup.length > 0) {
          return {
            id: Number(dup[0].id),
            paymentNumber: String(dup[0].payment_number),
            amount: roundMoney(dup[0].amount),
            journalEntryId: dup[0].journal_entry_id ? Number(dup[0].journal_entry_id) : null,
            alreadyExisted: true,
          };
        }
      }

      const payAccRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, gl_account_id, payment_method_id FROM payment_accounts WHERE id = ? FOR UPDATE`,
        [input.paymentAccountId],
      );
      if (payAccRows.length === 0) throw new AppError('Payment account not found.', 404, 'PAYMENT_ACCOUNT_NOT_FOUND');

      const totalAllocated = input.allocations.reduce(
        (sum, a) => sum.plus(a.allocatedAmount),
        new Decimal(0),
      );
      if (totalAllocated.gt(new Decimal(input.amount).plus('0.01'))) {
        throw new AppError('Supplier invoice allocations exceed payment amount.', 422, 'OVER_ALLOCATION');
      }

      const paymentNumber = await allocateNextDocumentNumber(conn, 'purchase_payment');
      const paymentDate = toIsoDate(input.paymentDate ?? new Date());
      const amt = roundMoney(input.amount);

      const ins = await executeWithConnection(
        conn,
        `INSERT INTO purchase_payments (
          payment_number, idempotency_key, purchase_order_id, supplier_invoice_id,
          supplier_id, payment_method_id, payment_account_id, is_advance,
          amount, payment_date, reference_no, notes, status, recorded_by, approved_by, approved_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'posted', ?, ?, NOW())`,
        [
          paymentNumber,
          input.idempotencyKey ?? null,
          input.purchaseOrderId ?? null,
          input.allocations[0]?.supplierInvoiceId ?? null,
          input.supplierId,
          input.paymentMethodId ?? (payAccRows[0].payment_method_id ? Number(payAccRows[0].payment_method_id) : null),
          input.paymentAccountId,
          input.isAdvance ? 1 : 0,
          amt,
          paymentDate,
          sanitizePlainText(input.referenceNo, 120),
          sanitizePlainText(input.notes, 500),
          meta.actor.user.id,
          meta.actor.user.id,
        ],
      );
      const purchasePaymentId = Number(ins.insertId);

      // Apply allocations to supplier invoices
      for (const alloc of input.allocations) {
        const invRows = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, total_amount, paid_amount, credit_applied_amount, purchase_order_id FROM supplier_invoices WHERE id = ? FOR UPDATE`,
          [alloc.supplierInvoiceId],
        );
        if (invRows.length === 0) {
          throw new AppError(`Supplier invoice #${alloc.supplierInvoiceId} not found.`, 404, 'SUPPLIER_INVOICE_NOT_FOUND');
        }
        const inv = invRows[0];
        const due = new Decimal(inv.total_amount || 0)
          .minus(inv.paid_amount || 0)
          .minus(inv.credit_applied_amount || 0);
        if (new Decimal(alloc.allocatedAmount).gt(due.plus('0.01'))) {
          throw new AppError(
            `Allocation ৳${alloc.allocatedAmount.toFixed(2)} exceeds supplier invoice remaining due ৳${due.toFixed(2)}.`,
            422,
            'SUPPLIER_INVOICE_OVERPAYMENT',
          );
        }

        await executeWithConnection(
          conn,
          `INSERT INTO supplier_payment_allocations (purchase_payment_id, supplier_invoice_id, allocated_amount, status, allocated_by)
           VALUES (?, ?, ?, 'active', ?)`,
          [purchasePaymentId, alloc.supplierInvoiceId, roundMoney(alloc.allocatedAmount), meta.actor.user.id],
        );

        const nextPaid = roundMoney(new Decimal(inv.paid_amount || 0).plus(alloc.allocatedAmount));
        const remaining = new Decimal(inv.total_amount || 0)
          .minus(nextPaid)
          .minus(inv.credit_applied_amount || 0);
        const nextStatus = remaining.lte('0.01') ? 'paid' : 'partially_paid';

        await executeWithConnection(
          conn,
          `UPDATE supplier_invoices SET paid_amount = ?, status = ? WHERE id = ?`,
          [nextPaid, nextStatus, alloc.supplierInvoiceId],
        );
      }

      if (input.purchaseOrderId) {
        await executeWithConnection(
          conn,
          `UPDATE purchase_orders SET paid_amount = COALESCE(paid_amount, 0) + ? WHERE id = ?`,
          [amt, input.purchaseOrderId],
        );
      }

      const evt = await postAccountingEventTx(conn, {
        eventKey: 'supplier_payment_posted',
        idempotencyKey: `supplier-payment:${purchasePaymentId}`,
        sourceModule: 'accounting',
        sourceType: 'purchase_payment',
        sourceId: purchasePaymentId,
        eventDate: paymentDate,
        amount: amt,
        voucherType: 'payment',
        referenceNumber: paymentNumber,
        description: `Supplier ${input.isAdvance ? 'Advance' : 'Payment'} ${paymentNumber}`,
        payload: { purchasePaymentId, supplierId: input.supplierId, amount: amt, isAdvance: input.isAdvance },
        actorUserId: meta.actor.user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        linesBuilder: (mapping) => [
          {
            accountId: Number(
              input.isAdvance && mapping.clearing_account_id
                ? mapping.clearing_account_id
                : mapping.debit_account_id,
            ),
            debitAmount: amt,
            creditAmount: 0,
            memo: input.isAdvance ? `Supplier advance ${paymentNumber}` : `AP Settlement ${paymentNumber}`,
            partyType: 'supplier',
            partyId: input.supplierId,
          },
          {
            accountId: Number(payAccRows[0].gl_account_id),
            debitAmount: 0,
            creditAmount: amt,
            memo: `Disbursement ${paymentNumber}`,
          },
        ],
      });

      if (evt.journalEntryId) {
        await executeWithConnection(
          conn,
          `UPDATE purchase_payments SET journal_entry_id = ? WHERE id = ?`,
          [evt.journalEntryId, purchasePaymentId],
        );
      }
      await syncPaymentAccountBalanceTx(conn, input.paymentAccountId, -amt);

      return { id: purchasePaymentId, paymentNumber, amount: amt, journalEntryId: evt.journalEntryId, alreadyExisted: false };
    });
  }

  // ==================== TRANSFERS & CHEQUES ====================
  async listAccountTransfers() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT t.*, f.name_en AS from_name, toacc.name_en AS to_name
       FROM account_transfers t
       JOIN payment_accounts f ON f.id = t.from_payment_account_id
       JOIN payment_accounts toacc ON toacc.id = t.to_payment_account_id
       ORDER BY t.transfer_date DESC, t.id DESC LIMIT 100`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      transferNumber: String(r.transfer_number),
      fromAccountName: String(r.from_name),
      toAccountName: String(r.to_name),
      transferDate: toIsoDate(r.transfer_date),
      amount: roundMoney(r.amount || 0),
      feeAmount: roundMoney(r.fee_amount || 0),
      referenceNo: r.reference_no ? String(r.reference_no) : null,
      status: String(r.status),
      journalEntryId: r.journal_entry_id ? Number(r.journal_entry_id) : null,
      notes: r.notes ? String(r.notes) : null,
    }));
  }

  async createAccountTransfer(
    meta: FinanceActorMeta,
    input: {
      fromPaymentAccountId: number;
      toPaymentAccountId: number;
      transferDate: string;
      amount: number;
      feeAmount: number;
      referenceNo?: string | null;
      notes?: string | null;
    },
  ) {
    if (input.fromPaymentAccountId === input.toPaymentAccountId) {
      throw new AppError('Source and destination payment accounts must be different.', 422, 'SAME_ACCOUNT_TRANSFER');
    }
    return withTransaction(async (conn) => {
      const ids = [input.fromPaymentAccountId, input.toPaymentAccountId].sort((a, b) => a - b);
      const accs = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, gl_account_id, name_en FROM payment_accounts WHERE id IN (?, ?) ORDER BY id ASC FOR UPDATE`,
        ids,
      );
      const fromAcc = accs.find((a) => Number(a.id) === input.fromPaymentAccountId);
      const toAcc = accs.find((a) => Number(a.id) === input.toPaymentAccountId);
      if (!fromAcc || !toAcc) throw new AppError('Payment account not found.', 404, 'PAYMENT_ACCOUNT_NOT_FOUND');

      const transferNumber = await allocateNextDocumentNumber(conn, 'contra_voucher');
      const amt = roundMoney(input.amount);
      const fee = roundMoney(input.feeAmount || 0);
      const totalOut = roundMoney(new Decimal(amt).plus(fee));

      const ins = await executeWithConnection(
        conn,
        `INSERT INTO account_transfers (
          transfer_number, from_payment_account_id, to_payment_account_id,
          transfer_date, amount, fee_amount, reference_no, status, notes, created_by, approved_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'posted', ?, ?, ?)`,
        [
          transferNumber,
          input.fromPaymentAccountId,
          input.toPaymentAccountId,
          input.transferDate,
          amt,
          fee,
          sanitizePlainText(input.referenceNo, 120),
          sanitizePlainText(input.notes, 500),
          meta.actor.user.id,
          meta.actor.user.id,
        ],
      );
      const transferId = Number(ins.insertId);

      const lines: JournalLineInput[] = [
        {
          accountId: Number(toAcc.gl_account_id),
          debitAmount: amt,
          creditAmount: 0,
          memo: `Transfer in from ${fromAcc.name_en}`,
        },
        {
          accountId: Number(fromAcc.gl_account_id),
          debitAmount: 0,
          creditAmount: totalOut,
          memo: `Transfer out to ${toAcc.name_en}`,
        },
      ];
      if (fee > 0) {
        const feeAcc = await getAccountByCodeTx(conn, '5150');
        if (!feeAcc) throw new AppError('Bank/MFS fee GL account (5150) missing.', 500, 'FEE_GL_MISSING');
        lines.push({
          accountId: Number(feeAcc.id),
          debitAmount: fee,
          creditAmount: 0,
          memo: `Transfer fee on ${transferNumber}`,
        });
      }

      const posted = await createOrPostJournalEntryTx(conn, {
        voucherType: 'contra',
        entryDate: input.transferDate,
        sourceModule: 'accounting',
        sourceType: 'account_transfer',
        sourceId: transferId,
        referenceNumber: transferNumber,
        description: `Contra Transfer ${transferNumber}: ${fromAcc.name_en} -> ${toAcc.name_en}`,
        lines,
        actorUserId: meta.actor.user.id,
        idempotencyKey: `transfer:${transferId}`,
        isAutoGenerated: true,
        allowControlAccounts: true,
        status: 'posted',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      await executeWithConnection(conn, `UPDATE account_transfers SET journal_entry_id = ? WHERE id = ?`, [
        posted.journalEntryId,
        transferId,
      ]);
      await syncPaymentAccountBalanceTx(conn, input.fromPaymentAccountId, -totalOut);
      await syncPaymentAccountBalanceTx(conn, input.toPaymentAccountId, amt);

      return { id: transferId, transferNumber, journalEntryId: posted.journalEntryId };
    });
  }

  async listCheques() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT c.*, pa.name_en AS payment_account_name
       FROM cheques c
       LEFT JOIN payment_accounts pa ON pa.id = c.payment_account_id
       ORDER BY c.cheque_date DESC, c.id DESC LIMIT 150`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      chequeNumber: String(r.cheque_number),
      direction: String(r.direction),
      partyType: String(r.party_type),
      partyId: r.party_id ? Number(r.party_id) : null,
      bankName: String(r.bank_name),
      branchName: r.branch_name ? String(r.branch_name) : null,
      issueDate: toIsoDate(r.issue_date),
      chequeDate: toIsoDate(r.cheque_date),
      amount: roundMoney(r.amount || 0),
      status: String(r.status),
      paymentAccountName: r.payment_account_name ? String(r.payment_account_name) : null,
      bounceReason: r.bounce_reason ? String(r.bounce_reason) : null,
      journalEntryId: r.journal_entry_id ? Number(r.journal_entry_id) : null,
    }));
  }

  async createCheque(
    meta: FinanceActorMeta,
    input: {
      chequeNumber: string;
      direction: 'received' | 'issued';
      partyType: 'customer' | 'supplier' | 'other';
      partyId?: number | null;
      paymentId?: number | null;
      purchasePaymentId?: number | null;
      paymentAccountId?: number | null;
      bankName: string;
      branchName?: string | null;
      issueDate: string;
      chequeDate: string;
      amount: number;
    },
  ) {
    const res = await executeStatement(
      `INSERT INTO cheques (
        cheque_number, direction, party_type, party_id, payment_id, purchase_payment_id,
        payment_account_id, bank_name, branch_name, issue_date, cheque_date, amount, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sanitizePlainText(input.chequeNumber, 64) || input.chequeNumber,
        input.direction,
        input.partyType,
        input.partyId ?? null,
        input.paymentId ?? null,
        input.purchasePaymentId ?? null,
        input.paymentAccountId ?? null,
        sanitizePlainText(input.bankName, 150) || input.bankName,
        sanitizePlainText(input.branchName, 120),
        input.issueDate,
        input.chequeDate,
        roundMoney(input.amount),
        input.direction === 'received' ? 'received' : 'issued',
        meta.actor.user.id,
      ],
    );
    return { id: Number(res.insertId) };
  }

  async updateChequeStatus(
    meta: FinanceActorMeta,
    chequeId: number,
    input: {
      status: 'deposited' | 'presented' | 'cleared' | 'bounced' | 'cancelled';
      paymentAccountId?: number | null;
      actionDate?: string;
      bounceReason?: string | null;
    },
  ) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT * FROM cheques WHERE id = ? FOR UPDATE`,
        [chequeId],
      );
      if (rows.length === 0) throw new AppError('Cheque not found.', 404, 'CHEQUE_NOT_FOUND');
      const chq = rows[0];
      const actionDate = toIsoDate(input.actionDate ?? new Date());
      const payAccId = input.paymentAccountId ?? (chq.payment_account_id ? Number(chq.payment_account_id) : null);

      let journalEntryId: number | null = chq.journal_entry_id ? Number(chq.journal_entry_id) : null;

      if (input.status === 'cleared') {
        if (!payAccId) {
          throw new AppError('Select the clearing bank payment account before marking cheque cleared.', 422, 'BANK_ACCOUNT_REQUIRED');
        }
        const paRows = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, gl_account_id FROM payment_accounts WHERE id = ? FOR UPDATE`,
          [payAccId],
        );
        if (paRows.length === 0) throw new AppError('Payment account not found.', 404, 'PAYMENT_ACCOUNT_NOT_FOUND');
        const bankGl = Number(paRows[0].gl_account_id);
        const amt = roundMoney(chq.amount || 0);

        const counterAcc =
          chq.direction === 'received'
            ? await getAccountByCodeTx(conn, chq.party_type === 'customer' ? '1100' : '1070')
            : await getAccountByCodeTx(conn, chq.party_type === 'supplier' ? '2010' : '2050');
        if (!counterAcc) throw new AppError('Clearing counterparty GL account missing.', 500, 'GL_MISSING');

        const lines: JournalLineInput[] =
          chq.direction === 'received'
            ? [
                { accountId: bankGl, debitAmount: amt, creditAmount: 0, memo: `Cheque ${chq.cheque_number} cleared` },
                {
                  accountId: Number(counterAcc.id),
                  debitAmount: 0,
                  creditAmount: amt,
                  memo: `Cheque ${chq.cheque_number} cleared`,
                  partyType: chq.party_type === 'customer' ? 'customer' : 'none',
                  partyId: chq.party_id ? Number(chq.party_id) : null,
                },
              ]
            : [
                {
                  accountId: Number(counterAcc.id),
                  debitAmount: amt,
                  creditAmount: 0,
                  memo: `Issued Cheque ${chq.cheque_number} cleared`,
                  partyType: chq.party_type === 'supplier' ? 'supplier' : 'none',
                  partyId: chq.party_id ? Number(chq.party_id) : null,
                },
                { accountId: bankGl, debitAmount: 0, creditAmount: amt, memo: `Cheque ${chq.cheque_number} bank clearing` },
              ];

        const posted = await createOrPostJournalEntryTx(conn, {
          voucherType: chq.direction === 'received' ? 'receipt' : 'payment',
          entryDate: actionDate,
          sourceModule: 'payment_management',
          sourceType: 'cheque_cleared',
          sourceId: chequeId,
          referenceNumber: String(chq.cheque_number),
          description: `Cheque ${chq.cheque_number} (${chq.bank_name}) cleared`,
          lines,
          actorUserId: meta.actor.user.id,
          idempotencyKey: `cheque-clear:${chequeId}`,
          isAutoGenerated: true,
          allowControlAccounts: true,
          status: 'posted',
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });
        journalEntryId = posted.journalEntryId;
        await syncPaymentAccountBalanceTx(conn, payAccId, chq.direction === 'received' ? amt : -amt);
      } else if (input.status === 'bounced' && journalEntryId) {
        await reverseJournalEntryTx(conn, {
          originalJournalEntryId: journalEntryId,
          reversalDate: actionDate,
          reason: `Cheque ${chq.cheque_number} bounced: ${input.bounceReason || 'Dishonored by bank'}`,
          actorUserId: meta.actor.user.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });
        if (payAccId) {
          const amt = roundMoney(chq.amount || 0);
          await syncPaymentAccountBalanceTx(conn, payAccId, chq.direction === 'received' ? -amt : amt);
        }
      }

      await executeWithConnection(
        conn,
        `UPDATE cheques
         SET status = ?, payment_account_id = COALESCE(?, payment_account_id),
             cleared_at = CASE WHEN ? = 'cleared' THEN NOW() ELSE cleared_at END,
             bounced_at = CASE WHEN ? = 'bounced' THEN NOW() ELSE bounced_at END,
             bounce_reason = COALESCE(?, bounce_reason),
             journal_entry_id = COALESCE(?, journal_entry_id)
         WHERE id = ?`,
        [
          input.status,
          payAccId,
          input.status,
          input.status,
          sanitizePlainText(input.bounceReason, 500),
          journalEntryId,
          chequeId,
        ],
      );

      return { id: chequeId, status: input.status, journalEntryId };
    });
  }

  // ==================== BANK RECONCILIATION ====================
  async listBankReconciliationSessions() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT brs.*, pa.name_en AS payment_account_name, u.full_name AS reconciled_by_name
       FROM bank_reconciliation_sessions brs
       JOIN payment_accounts pa ON pa.id = brs.payment_account_id
       LEFT JOIN users u ON u.id = brs.reconciled_by
       ORDER BY brs.created_at DESC LIMIT 50`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      reconciliationNumber: String(r.reconciliation_number),
      paymentAccountId: Number(r.payment_account_id),
      paymentAccountName: String(r.payment_account_name),
      statementStartDate: toIsoDate(r.statement_start_date),
      statementEndDate: toIsoDate(r.statement_end_date),
      openingStatementBalance: roundMoney(r.opening_statement_balance || 0),
      closingStatementBalance: roundMoney(r.closing_statement_balance || 0),
      bookClosingBalance: roundMoney(r.book_closing_balance || 0),
      differenceAmount: roundMoney(r.difference_amount || 0),
      status: String(r.status),
      reconciledByName: r.reconciled_by_name ? String(r.reconciled_by_name) : null,
    }));
  }

  async getBankReconciliationDetail(sessionId: number) {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT brs.*, pa.name_en AS payment_account_name, pa.gl_account_id
       FROM bank_reconciliation_sessions brs
       JOIN payment_accounts pa ON pa.id = brs.payment_account_id
       WHERE brs.id = ? LIMIT 1`,
      [sessionId],
    );
    if (rows.length === 0) throw new AppError('Reconciliation session not found.', 404, 'RECON_NOT_FOUND');
    const sess = rows[0];

    const [statementLines, bookLines] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT * FROM bank_statement_lines WHERE reconciliation_session_id = ? ORDER BY transaction_date ASC, id ASC`,
        [sessionId],
      ),
      queryRows<RowDataPacket[]>(
        `SELECT jel.id, je.entry_number, je.entry_date, je.description, jel.debit_amount, jel.credit_amount, jel.reconciled_flag
         FROM journal_entry_lines jel
         JOIN journal_entries je ON je.id = jel.journal_entry_id
         WHERE jel.account_id = ? AND je.status = 'posted'
           AND je.entry_date >= ? AND je.entry_date <= ?
         ORDER BY je.entry_date ASC`,
        [Number(sess.gl_account_id), toIsoDate(sess.statement_start_date), toIsoDate(sess.statement_end_date)],
      ),
    ]);

    return {
      session: {
        id: Number(sess.id),
        reconciliationNumber: String(sess.reconciliation_number),
        paymentAccountId: Number(sess.payment_account_id),
        paymentAccountName: String(sess.payment_account_name),
        statementStartDate: toIsoDate(sess.statement_start_date),
        statementEndDate: toIsoDate(sess.statement_end_date),
        openingStatementBalance: roundMoney(sess.opening_statement_balance || 0),
        closingStatementBalance: roundMoney(sess.closing_statement_balance || 0),
        bookClosingBalance: roundMoney(sess.book_closing_balance || 0),
        differenceAmount: roundMoney(sess.difference_amount || 0),
        status: String(sess.status),
      },
      statementLines: statementLines.map((l) => ({
        id: Number(l.id),
        transactionDate: toIsoDate(l.transaction_date),
        description: String(l.description),
        bankReference: l.bank_reference ? String(l.bank_reference) : null,
        debitAmount: roundMoney(l.debit_amount || 0),
        creditAmount: roundMoney(l.credit_amount || 0),
        matchStatus: String(l.match_status),
        matchedJournalLineId: l.matched_journal_line_id ? Number(l.matched_journal_line_id) : null,
      })),
      bookLines: bookLines.map((b) => ({
        id: Number(b.id),
        entryNumber: String(b.entry_number),
        entryDate: toIsoDate(b.entry_date),
        description: String(b.description),
        debitAmount: roundMoney(b.debit_amount || 0),
        creditAmount: roundMoney(b.credit_amount || 0),
        reconciled: Boolean(b.reconciled_flag),
      })),
    };
  }

  async createBankReconciliationSession(
    meta: FinanceActorMeta,
    input: {
      paymentAccountId: number;
      statementStartDate: string;
      statementEndDate: string;
      openingStatementBalance: number;
      closingStatementBalance: number;
      notes?: string | null;
      lines: Array<{
        transactionDate: string;
        valueDate?: string | null;
        description: string;
        bankReference?: string | null;
        debitAmount: number;
        creditAmount: number;
        runningBalance?: number | null;
      }>;
    },
  ) {
    return withTransaction(async (conn) => {
      const paRows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT id, current_balance FROM payment_accounts WHERE id = ? LIMIT 1`,
        [input.paymentAccountId],
      );
      if (paRows.length === 0) throw new AppError('Payment account not found.', 404, 'PAYMENT_ACCOUNT_NOT_FOUND');

      const bookBal = roundMoney(paRows[0].current_balance || 0);
      const diff = roundMoney(new Decimal(input.closingStatementBalance).minus(bookBal));
      const reconNum = await allocateNextDocumentNumber(conn, 'bank_reconciliation');

      const ins = await executeWithConnection(
        conn,
        `INSERT INTO bank_reconciliation_sessions (
          reconciliation_number, payment_account_id, statement_start_date, statement_end_date,
          opening_statement_balance, closing_statement_balance, book_closing_balance, difference_amount,
          status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'in_progress', ?)`,
        [
          reconNum,
          input.paymentAccountId,
          input.statementStartDate,
          input.statementEndDate,
          roundMoney(input.openingStatementBalance),
          roundMoney(input.closingStatementBalance),
          bookBal,
          diff,
          sanitizePlainText(input.notes, 500),
        ],
      );
      const sessionId = Number(ins.insertId);

      for (const l of input.lines) {
        await executeWithConnection(
          conn,
          `INSERT INTO bank_statement_lines (
            reconciliation_session_id, transaction_date, value_date, description,
            bank_reference, debit_amount, credit_amount, running_balance, match_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'unmatched')`,
          [
            sessionId,
            l.transactionDate,
            l.valueDate ?? null,
            sanitizePlainText(l.description, 255) || l.description,
            sanitizePlainText(l.bankReference, 120),
            roundMoney(l.debitAmount || 0),
            roundMoney(l.creditAmount || 0),
            l.runningBalance !== undefined && l.runningBalance !== null ? roundMoney(l.runningBalance) : null,
          ],
        );
      }

      await writeAccountingAuditTx(conn, {
        actionType: 'BANK_RECON_CREATED',
        entityType: 'bank_reconciliation_sessions',
        entityId: sessionId,
        actorUserId: meta.actor.user.id,
        details: `Started reconciliation ${reconNum} with ${input.lines.length} statement lines`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return { id: sessionId, reconciliationNumber: reconNum, differenceAmount: diff };
    });
  }

  async matchBankStatementLine(
    meta: FinanceActorMeta,
    lineId: number,
    input: {
      matchStatus: 'matched' | 'excluded' | 'unmatched' | 'adjustment_posted';
      matchedJournalLineId?: number | null;
      matchedPaymentId?: number | null;
      matchedExpenseId?: number | null;
      matchedTransferId?: number | null;
      adjustmentAccountId?: number | null;
    },
  ) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT bsl.*, brs.payment_account_id, pa.gl_account_id
         FROM bank_statement_lines bsl
         JOIN bank_reconciliation_sessions brs ON brs.id = bsl.reconciliation_session_id
         JOIN payment_accounts pa ON pa.id = brs.payment_account_id
         WHERE bsl.id = ? FOR UPDATE`,
        [lineId],
      );
      if (rows.length === 0) throw new AppError('Statement line not found.', 404, 'STATEMENT_LINE_NOT_FOUND');
      const line = rows[0];

      let matchedJelId = input.matchedJournalLineId ?? null;
      if (input.matchStatus === 'adjustment_posted') {
        if (!input.adjustmentAccountId) {
          throw new AppError('Select an adjustment GL account (e.g., Bank Charges 5150).', 422, 'ADJUSTMENT_GL_REQUIRED');
        }
        const debitAmt = roundMoney(line.debit_amount || 0); // Bank debit = outflow
        const creditAmt = roundMoney(line.credit_amount || 0); // Bank credit = inflow
        const amt = debitAmt > 0 ? debitAmt : creditAmt;
        const lines: JournalLineInput[] =
          debitAmt > 0
            ? [
                { accountId: input.adjustmentAccountId, debitAmount: amt, creditAmount: 0, memo: String(line.description) },
                { accountId: Number(line.gl_account_id), debitAmount: 0, creditAmount: amt, memo: String(line.description) },
              ]
            : [
                { accountId: Number(line.gl_account_id), debitAmount: amt, creditAmount: 0, memo: String(line.description) },
                { accountId: input.adjustmentAccountId, debitAmount: 0, creditAmount: amt, memo: String(line.description) },
              ];
        const posted = await createOrPostJournalEntryTx(conn, {
          voucherType: 'journal',
          entryDate: toIsoDate(line.transaction_date),
          sourceModule: 'accounting',
          sourceType: 'bank_recon_adjustment',
          sourceId: lineId,
          referenceNumber: String(line.bank_reference || `RECON-${lineId}`),
          description: `Bank Reconciliation Adjustment: ${line.description}`,
          lines,
          actorUserId: meta.actor.user.id,
          idempotencyKey: `bank-recon-adj:${lineId}`,
          isAutoGenerated: true,
          allowControlAccounts: true,
          status: 'posted',
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });
        await syncPaymentAccountBalanceTx(
          conn,
          Number(line.payment_account_id),
          creditAmt > 0 ? amt : -amt,
        );
        const jelRows = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id FROM journal_entry_lines WHERE journal_entry_id = ? AND account_id = ? LIMIT 1`,
          [posted.journalEntryId, Number(line.gl_account_id)],
        );
        matchedJelId = jelRows[0] ? Number(jelRows[0].id) : null;
      }

      if (matchedJelId) {
        await executeWithConnection(
          conn,
          `UPDATE journal_entry_lines SET reconciled_flag = ? WHERE id = ?`,
          [input.matchStatus === 'unmatched' ? 0 : 1, matchedJelId],
        );
      }

      await executeWithConnection(
        conn,
        `UPDATE bank_statement_lines
         SET match_status = ?, matched_journal_line_id = ?, matched_payment_id = ?,
             matched_expense_id = ?, matched_transfer_id = ?, matched_by = ?, matched_at = NOW()
         WHERE id = ?`,
        [
          input.matchStatus,
          matchedJelId,
          input.matchedPaymentId ?? null,
          input.matchedExpenseId ?? null,
          input.matchedTransferId ?? null,
          meta.actor.user.id,
          lineId,
        ],
      );

      return { id: lineId, matchStatus: input.matchStatus, matchedJournalLineId: matchedJelId };
    });
  }

  async completeBankReconciliation(meta: FinanceActorMeta, sessionId: number) {
    return withTransaction(async (conn) => {
      const rows = await queryWithConnection<RowDataPacket[]>(
        conn,
        `SELECT brs.*, pa.current_balance FROM bank_reconciliation_sessions brs
         JOIN payment_accounts pa ON pa.id = brs.payment_account_id
         WHERE brs.id = ? FOR UPDATE`,
        [sessionId],
      );
      if (rows.length === 0) throw new AppError('Reconciliation session not found.', 404, 'RECON_NOT_FOUND');
      const bookBal = roundMoney(rows[0].current_balance || 0);
      const diff = roundMoney(new Decimal(rows[0].closing_statement_balance || 0).minus(bookBal));
      await executeWithConnection(
        conn,
        `UPDATE bank_reconciliation_sessions
         SET status = 'reconciled', book_closing_balance = ?, difference_amount = ?, reconciled_by = ?, reconciled_at = NOW()
         WHERE id = ?`,
        [bookBal, diff, meta.actor.user.id, sessionId],
      );
      return { id: sessionId, status: 'reconciled', differenceAmount: diff };
    });
  }

  // ==================== OPENING BALANCES, EQUITY, LOANS, FIXED ASSETS ====================
  async listOpeningBalanceBatches() {
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT ob.*, u1.full_name AS created_by_name, u2.full_name AS approved_by_name
       FROM opening_balance_batches ob
       LEFT JOIN users u1 ON u1.id = ob.created_by
       LEFT JOIN users u2 ON u2.id = ob.approved_by
       ORDER BY ob.created_at DESC LIMIT 50`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      batchNumber: String(r.batch_number),
      effectiveDate: toIsoDate(r.effective_date),
      status: String(r.status),
      totalDebit: roundMoney(r.total_debit || 0),
      totalCredit: roundMoney(r.total_credit || 0),
      journalEntryId: r.journal_entry_id ? Number(r.journal_entry_id) : null,
      notes: r.notes ? String(r.notes) : null,
      createdByName: r.created_by_name ? String(r.created_by_name) : null,
      approvedByName: r.approved_by_name ? String(r.approved_by_name) : null,
    }));
  }

  async createOpeningBalanceBatch(
    meta: FinanceActorMeta,
    input: {
      effectiveDate: string;
      notes?: string | null;
      postImmediately: boolean;
      lines: Array<{
        accountId: number;
        paymentAccountId?: number | null;
        partyType: 'customer' | 'supplier' | 'none';
        partyId?: number | null;
        debitAmount: number;
        creditAmount: number;
        memo?: string | null;
      }>;
    },
  ) {
    return withTransaction(async (conn) => {
      const batchNumber = await allocateNextDocumentNumber(conn, 'opening_balance');
      let sumDr = new Decimal(0);
      let sumCr = new Decimal(0);
      for (const l of input.lines) {
        sumDr = sumDr.plus(l.debitAmount || 0);
        sumCr = sumCr.plus(l.creditAmount || 0);
      }

      const finalLines: JournalLineInput[] = input.lines.map((l) => ({
        accountId: l.accountId,
        debitAmount: roundMoney(l.debitAmount || 0),
        creditAmount: roundMoney(l.creditAmount || 0),
        memo: l.memo || `Opening balance (${batchNumber})`,
        partyType: l.partyType,
        partyId: l.partyId ?? null,
      }));

      // Balance against explicit 3090 Opening Balance Equity if user entered asset/liability opening balances without offset
      const diff = sumDr.minus(sumCr);
      if (diff.abs().gte('0.01')) {
        const obeAcc = await getAccountByCodeTx(conn, '3090');
        if (!obeAcc) throw new AppError('Opening Balance Equity account (3090) missing.', 500, 'OBE_MISSING');
        if (diff.gt(0)) {
          finalLines.push({
            accountId: Number(obeAcc.id),
            debitAmount: 0,
            creditAmount: roundMoney(diff),
            memo: `Opening Balance Equity offset (${batchNumber})`,
          });
          sumCr = sumCr.plus(diff);
        } else {
          finalLines.push({
            accountId: Number(obeAcc.id),
            debitAmount: roundMoney(diff.abs()),
            creditAmount: 0,
            memo: `Opening Balance Equity offset (${batchNumber})`,
          });
          sumDr = sumDr.plus(diff.abs());
        }
      }

      const ins = await executeWithConnection(
        conn,
        `INSERT INTO opening_balance_batches (
          batch_number, effective_date, status, total_debit, total_credit, notes, created_by, approved_by, posted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          batchNumber,
          input.effectiveDate,
          input.postImmediately ? 'posted' : 'draft',
          roundMoney(sumDr),
          roundMoney(sumCr),
          sanitizePlainText(input.notes, 500),
          meta.actor.user.id,
          input.postImmediately ? meta.actor.user.id : null,
          input.postImmediately ? new Date() : null,
        ],
      );
      const batchId = Number(ins.insertId);

      for (const l of input.lines) {
        await executeWithConnection(
          conn,
          `INSERT INTO opening_balance_lines (
            opening_balance_batch_id, account_id, payment_account_id, party_type, party_id, debit_amount, credit_amount, memo
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            batchId,
            l.accountId,
            l.paymentAccountId ?? null,
            l.partyType,
            l.partyId ?? null,
            roundMoney(l.debitAmount || 0),
            roundMoney(l.creditAmount || 0),
            sanitizePlainText(l.memo, 255),
          ],
        );
      }

      let journalEntryId: number | null = null;
      if (input.postImmediately) {
        const posted = await createOrPostJournalEntryTx(conn, {
          voucherType: 'opening',
          entryDate: input.effectiveDate,
          sourceModule: 'accounting',
          sourceType: 'opening_balance',
          sourceId: batchId,
          referenceNumber: batchNumber,
          description: `Opening Balance Batch ${batchNumber}`,
          lines: finalLines,
          actorUserId: meta.actor.user.id,
          idempotencyKey: `opening-balance:${batchId}`,
          isAutoGenerated: true,
          allowControlAccounts: true,
          status: 'posted',
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });
        journalEntryId = posted.journalEntryId;
        await executeWithConnection(
          conn,
          `UPDATE opening_balance_batches SET journal_entry_id = ? WHERE id = ?`,
          [journalEntryId, batchId],
        );
        for (const l of input.lines) {
          if (l.paymentAccountId) {
            const delta = roundMoney(new Decimal(l.debitAmount || 0).minus(l.creditAmount || 0));
            await syncPaymentAccountBalanceTx(conn, l.paymentAccountId, delta);
          }
        }
      }

      return { id: batchId, batchNumber, status: input.postImmediately ? 'posted' : 'draft', journalEntryId };
    });
  }

  async listCapitalLoansAndAssets() {
    const [equity, loans, assets] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT et.*, a.account_code, a.name_en AS equity_account_name, pa.name_en AS payment_account_name
         FROM equity_transactions et
         JOIN accounts a ON a.id = et.equity_account_id
         LEFT JOIN payment_accounts pa ON pa.id = et.payment_account_id
         ORDER BY et.transaction_date DESC, et.id DESC LIMIT 100`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT la.*, a.account_code, a.name_en AS loan_account_name
         FROM loan_accounts la JOIN accounts a ON a.id = la.loan_account_id
         ORDER BY la.created_at DESC LIMIT 100`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT fa.*, a.account_code, a.name_en AS asset_account_name
         FROM fixed_assets fa JOIN accounts a ON a.id = fa.asset_account_id
         ORDER BY fa.acquisition_date DESC LIMIT 100`,
      ),
    ]);

    return {
      equityTransactions: equity.map((e) => ({
        id: Number(e.id),
        transactionNumber: String(e.transaction_number),
        transactionType: String(e.transaction_type),
        transactionDate: toIsoDate(e.transaction_date),
        equityAccountLabel: `${e.account_code} — ${e.equity_account_name}`,
        paymentAccountName: e.payment_account_name ? String(e.payment_account_name) : null,
        amount: roundMoney(e.amount || 0),
        notes: e.notes ? String(e.notes) : null,
      })),
      loanAccounts: loans.map((l) => ({
        id: Number(l.id),
        loanCode: String(l.loan_code),
        lenderName: String(l.lender_name),
        loanAccountLabel: `${l.account_code} — ${l.loan_account_name}`,
        principalAmount: roundMoney(l.principal_amount || 0),
        outstandingPrincipal: roundMoney(l.outstanding_principal || 0),
        startDate: toIsoDate(l.start_date),
        maturityDate: l.maturity_date ? toIsoDate(l.maturity_date) : null,
        status: String(l.status),
      })),
      fixedAssets: assets.map((f) => ({
        id: Number(f.id),
        assetCode: String(f.asset_code),
        assetNameEn: String(f.asset_name_en),
        assetNameBn: f.asset_name_bn ? String(f.asset_name_bn) : null,
        assetAccountLabel: `${f.account_code} — ${f.asset_account_name}`,
        acquisitionDate: toIsoDate(f.acquisition_date),
        acquisitionCost: roundMoney(f.acquisition_cost || 0),
        salvageValue: roundMoney(f.salvage_value || 0),
        accumulatedDepreciation: roundMoney(f.accumulated_depreciation || 0),
        status: String(f.status),
      })),
    };
  }

  async createEquityTransaction(
    meta: FinanceActorMeta,
    input: {
      transactionType: 'capital_injection' | 'owner_drawing' | 'dividend_distribution' | 'retained_earnings_transfer';
      transactionDate: string;
      equityAccountId: number;
      paymentAccountId?: number | null;
      amount: number;
      notes?: string | null;
    },
  ) {
    return withTransaction(async (conn) => {
      const txNum = await allocateNextDocumentNumber(conn, 'journal_entry');
      const amt = roundMoney(input.amount);
      const ins = await executeWithConnection(
        conn,
        `INSERT INTO equity_transactions (
          transaction_number, transaction_type, transaction_date, equity_account_id, payment_account_id, amount, notes, created_by, approved_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          txNum,
          input.transactionType,
          input.transactionDate,
          input.equityAccountId,
          input.paymentAccountId ?? null,
          amt,
          sanitizePlainText(input.notes, 500),
          meta.actor.user.id,
          meta.actor.user.id,
        ],
      );
      const id = Number(ins.insertId);
      let journalEntryId: number | null = null;

      if (input.paymentAccountId) {
        const paRows = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, gl_account_id FROM payment_accounts WHERE id = ? FOR UPDATE`,
          [input.paymentAccountId],
        );
        if (paRows.length === 0) throw new AppError('Payment account not found.', 404, 'PAYMENT_ACCOUNT_NOT_FOUND');
        const cashGl = Number(paRows[0].gl_account_id);
        const isInflow = input.transactionType === 'capital_injection';
        const posted = await createOrPostJournalEntryTx(conn, {
          voucherType: isInflow ? 'receipt' : 'payment',
          entryDate: input.transactionDate,
          sourceModule: 'accounting',
          sourceType: `equity_${input.transactionType}`,
          sourceId: id,
          referenceNumber: txNum,
          description: `Equity ${input.transactionType.replace(/_/g, ' ')} ${txNum}`,
          lines: isInflow
            ? [
                { accountId: cashGl, debitAmount: amt, creditAmount: 0, memo: 'Owner capital contribution' },
                { accountId: input.equityAccountId, debitAmount: 0, creditAmount: amt, memo: 'Owner equity credit' },
              ]
            : [
                { accountId: input.equityAccountId, debitAmount: amt, creditAmount: 0, memo: 'Owner drawing/distribution' },
                { accountId: cashGl, debitAmount: 0, creditAmount: amt, memo: 'Cash/Bank payout' },
              ],
          actorUserId: meta.actor.user.id,
          idempotencyKey: `equity:${id}`,
          isAutoGenerated: true,
          allowControlAccounts: true,
          status: 'posted',
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });
        journalEntryId = posted.journalEntryId;
        await executeWithConnection(conn, `UPDATE equity_transactions SET journal_entry_id = ? WHERE id = ?`, [
          journalEntryId,
          id,
        ]);
        await syncPaymentAccountBalanceTx(conn, input.paymentAccountId, isInflow ? amt : -amt);
      }

      return { id, transactionNumber: txNum, journalEntryId };
    });
  }

  async createLoanAccount(meta: FinanceActorMeta, input: any) {
    return withTransaction(async (conn) => {
      const amt = roundMoney(input.principalAmount);
      const ins = await executeWithConnection(
        conn,
        `INSERT INTO loan_accounts (
          loan_code, lender_name, loan_account_id, interest_expense_account_id,
          principal_amount, outstanding_principal, start_date, maturity_date, status, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        [
          sanitizePlainText(input.loanCode, 40) || input.loanCode,
          sanitizePlainText(input.lenderName, 150) || input.lenderName,
          input.loanAccountId,
          input.interestExpenseAccountId ?? null,
          amt,
          amt,
          input.startDate,
          input.maturityDate ?? null,
          sanitizePlainText(input.notes, 500),
          meta.actor.user.id,
        ],
      );
      const id = Number(ins.insertId);
      if (input.postDisbursementJournal && input.paymentAccountId) {
        const paRows = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, gl_account_id FROM payment_accounts WHERE id = ? FOR UPDATE`,
          [input.paymentAccountId],
        );
        if (paRows.length > 0) {
          await createOrPostJournalEntryTx(conn, {
            voucherType: 'receipt',
            entryDate: input.startDate,
            sourceModule: 'accounting',
            sourceType: 'loan_disbursement',
            sourceId: id,
            referenceNumber: String(input.loanCode),
            description: `Loan disbursement from ${input.lenderName}`,
            lines: [
              { accountId: Number(paRows[0].gl_account_id), debitAmount: amt, creditAmount: 0, memo: 'Loan proceeds deposited' },
              { accountId: input.loanAccountId, debitAmount: 0, creditAmount: amt, memo: `Loan liability ${input.loanCode}` },
            ],
            actorUserId: meta.actor.user.id,
            idempotencyKey: `loan:${id}`,
            isAutoGenerated: true,
            allowControlAccounts: true,
            status: 'posted',
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          });
          await syncPaymentAccountBalanceTx(conn, input.paymentAccountId, amt);
        }
      }
      return { id };
    });
  }

  async createFixedAsset(meta: FinanceActorMeta, input: any) {
    return withTransaction(async (conn) => {
      const cost = roundMoney(input.acquisitionCost);
      const ins = await executeWithConnection(
        conn,
        `INSERT INTO fixed_assets (
          asset_code, asset_name_en, asset_name_bn, asset_account_id,
          acquisition_date, acquisition_cost, salvage_value, useful_life_months, status, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        [
          sanitizePlainText(input.assetCode, 40) || input.assetCode,
          sanitizePlainText(input.assetNameEn, 180) || input.assetNameEn,
          sanitizePlainText(input.assetNameBn, 180),
          input.assetAccountId,
          input.acquisitionDate,
          cost,
          roundMoney(input.salvageValue || 0),
          input.usefulLifeMonths ?? null,
          sanitizePlainText(input.notes, 500),
          meta.actor.user.id,
        ],
      );
      const id = Number(ins.insertId);
      if (input.postAcquisitionJournal && input.paymentAccountId) {
        const paRows = await queryWithConnection<RowDataPacket[]>(
          conn,
          `SELECT id, gl_account_id FROM payment_accounts WHERE id = ? FOR UPDATE`,
          [input.paymentAccountId],
        );
        if (paRows.length > 0) {
          const posted = await createOrPostJournalEntryTx(conn, {
            voucherType: 'payment',
            entryDate: input.acquisitionDate,
            sourceModule: 'accounting',
            sourceType: 'fixed_asset_acquisition',
            sourceId: id,
            referenceNumber: String(input.assetCode),
            description: `Fixed Asset Acquisition: ${input.assetNameEn}`,
            lines: [
              { accountId: input.assetAccountId, debitAmount: cost, creditAmount: 0, memo: input.assetNameEn },
              { accountId: Number(paRows[0].gl_account_id), debitAmount: 0, creditAmount: cost, memo: `Asset purchase ${input.assetCode}` },
            ],
            actorUserId: meta.actor.user.id,
            idempotencyKey: `fixed-asset:${id}`,
            isAutoGenerated: true,
            allowControlAccounts: true,
            status: 'posted',
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          });
          await executeWithConnection(conn, `UPDATE fixed_assets SET journal_entry_id = ? WHERE id = ?`, [
            posted.journalEntryId,
            id,
          ]);
          await syncPaymentAccountBalanceTx(conn, input.paymentAccountId, -cost);
        }
      }
      return { id };
    });
  }

  // ==================== ACCOUNTING EVENTS & AUDIT LOGS ====================
  async listAccountingEventsAndAuditLogs() {
    const [events, auditLogs] = await Promise.all([
      queryRows<RowDataPacket[]>(
        `SELECT ae.*, je.entry_number
         FROM accounting_events ae
         LEFT JOIN journal_entries je ON je.id = ae.journal_entry_id
         ORDER BY ae.created_at DESC LIMIT 150`,
      ),
      queryRows<RowDataPacket[]>(
        `SELECT aal.*, u.full_name AS actor_name, je.entry_number
         FROM accounting_audit_logs aal
         LEFT JOIN users u ON u.id = aal.actor_user_id
         LEFT JOIN journal_entries je ON je.id = aal.journal_entry_id
         ORDER BY aal.created_at DESC LIMIT 150`,
      ),
    ]);

    return {
      events: events.map((e) => ({
        id: Number(e.id),
        eventUuid: String(e.event_uuid),
        eventKey: String(e.event_key),
        sourceModule: String(e.source_module),
        sourceType: String(e.source_type),
        sourceId: Number(e.source_id),
        eventDate: toIsoDate(e.event_date),
        amount: roundMoney(e.amount || 0),
        status: String(e.status),
        journalEntryId: e.journal_entry_id ? Number(e.journal_entry_id) : null,
        entryNumber: e.entry_number ? String(e.entry_number) : null,
        errorMessage: e.error_message ? String(e.error_message) : null,
        retryCount: Number(e.retry_count || 0),
        createdAt: String(e.created_at),
      })),
      auditLogs: auditLogs.map((a) => ({
        id: Number(a.id),
        moduleKey: a.module_key ? String(a.module_key) : 'accounting',
        actionType: String(a.action_type),
        entityType: a.entity_type ? String(a.entity_type) : null,
        entityId: a.entity_id ? Number(a.entity_id) : null,
        entryNumber: a.entry_number ? String(a.entry_number) : null,
        actorName: a.actor_name ? String(a.actor_name) : 'System',
        details: String(a.details),
        createdAt: String(a.created_at),
      })),
    };
  }

  /**
   * Phase 13 Delivery COD & COGS Accounting Readiness Hook.
   * Does not implement courier dispatch UI; exposes clean idempotent GL posting contract for Phase 13.
   */
  async recordPhase13CodSettlementHook(
    conn: PoolConnection,
    params: {
      settlementReference: string;
      orderId: number;
      customerId: number | null;
      collectedAmount: number;
      courierFeeAmount?: number;
      settlementDate: string;
      paymentAccountId: number;
      actorUserId: number | null;
    },
  ) {
    const paRows = await queryWithConnection<RowDataPacket[]>(
      conn,
      `SELECT id, gl_account_id FROM payment_accounts WHERE id = ? FOR UPDATE`,
      [params.paymentAccountId],
    );
    if (paRows.length === 0) throw new AppError('Settlement payment account not found.', 404, 'PAYMENT_ACCOUNT_NOT_FOUND');

    const gross = roundMoney(params.collectedAmount);
    const fee = roundMoney(params.courierFeeAmount || 0);
    const netDeposit = roundMoney(Decimal.max(0, new Decimal(gross).minus(fee)));

    const evt = await postAccountingEventTx(conn, {
      eventKey: 'cod_settlement_received',
      idempotencyKey: `cod-settlement:${params.settlementReference}`,
      sourceModule: 'delivery_management',
      sourceType: 'cod_settlement',
      sourceId: params.orderId,
      eventDate: params.settlementDate,
      amount: gross,
      voucherType: 'receipt',
      referenceNumber: params.settlementReference,
      description: `Phase 13 COD Settlement ${params.settlementReference} (Order #${params.orderId})`,
      payload: params,
      actorUserId: params.actorUserId,
      linesBuilder: (mapping) => {
        const lines: JournalLineInput[] = [
          {
            accountId: Number(paRows[0].gl_account_id),
            debitAmount: netDeposit,
            creditAmount: 0,
            memo: `COD net deposit — ${params.settlementReference}`,
            orderId: params.orderId,
          },
          {
            accountId: Number(mapping.credit_account_id),
            debitAmount: 0,
            creditAmount: gross,
            memo: `COD clearing — Order #${params.orderId}`,
            partyType: params.customerId ? 'customer' : 'none',
            partyId: params.customerId,
            orderId: params.orderId,
          },
        ];
        if (fee > 0 && mapping.clearing_account_id) {
          lines.push({
            accountId: Number(mapping.clearing_account_id),
            debitAmount: fee,
            creditAmount: 0,
            memo: `Courier COD fee — ${params.settlementReference}`,
            orderId: params.orderId,
          });
        }
        return lines;
      },
    });

    if (evt.status === 'posted') {
      await syncPaymentAccountBalanceTx(conn, params.paymentAccountId, netDeposit);
    }
    return evt;
  }
}

export const accountingService = new AccountingService();
