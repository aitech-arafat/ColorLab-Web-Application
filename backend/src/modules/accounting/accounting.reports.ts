import type { RowDataPacket } from 'mysql2/promise';
import { Decimal } from 'decimal.js';
import { queryRows } from '../../config/database.js';
import { neutralizeCsvCell } from '../payments/payments.pure.js';
import {
  computeAgingBuckets,
  computeBalanceSheet,
  computeOrderProfitability,
  computeProfitAndLoss,
  computeTrialBalance,
  roundMoney,
} from './accounting.pure.js';
import type {
  AccountTypeKey,
  AgingEntryInput,
  NormalBalance,
  TrialBalanceAccountRow,
} from './accounting.types.js';

export function buildSafeCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const lines: string[] = [headers.map((h) => neutralizeCsvCell(h)).join(',')];
  for (const row of rows) {
    lines.push(row.map((cell) => neutralizeCsvCell(cell)).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export class AccountingReportsService {
  async getTrialBalance(params: { fromDate?: string; toDate?: string }) {
    const fromDate = params.fromDate || '2000-01-01';
    const toDate = params.toDate || new Date().toISOString().slice(0, 10);

    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
        a.id AS account_id,
        a.account_code,
        a.name_en,
        a.name_bn,
        atp.type_key,
        a.normal_balance,
        COALESCE(a.opening_balance, 0) AS base_opening,
        COALESCE(SUM(CASE WHEN je.status = 'posted' AND je.entry_date < ? THEN jel.debit_amount ELSE 0 END), 0) AS prior_debit,
        COALESCE(SUM(CASE WHEN je.status = 'posted' AND je.entry_date < ? THEN jel.credit_amount ELSE 0 END), 0) AS prior_credit,
        COALESCE(SUM(CASE WHEN je.status = 'posted' AND je.entry_date >= ? AND je.entry_date <= ? THEN jel.debit_amount ELSE 0 END), 0) AS period_debit,
        COALESCE(SUM(CASE WHEN je.status = 'posted' AND je.entry_date >= ? AND je.entry_date <= ? THEN jel.credit_amount ELSE 0 END), 0) AS period_credit
      FROM accounts a
      JOIN account_groups ag ON ag.id = a.account_group_id
      JOIN account_types atp ON atp.id = ag.account_type_id
      LEFT JOIN journal_entry_lines jel ON jel.account_id = a.id
      LEFT JOIN journal_entries je ON je.id = jel.journal_entry_id
      WHERE a.is_posting_allowed = 1
      GROUP BY a.id, a.account_code, a.name_en, a.name_bn, atp.type_key, a.normal_balance, a.opening_balance
      ORDER BY a.account_code ASC`,
      [fromDate, fromDate, fromDate, toDate, fromDate, toDate],
    );

    const input: TrialBalanceAccountRow[] = rows.map((r) => {
      const normalBalance = String(r.normal_balance) as NormalBalance;
      const baseOpen = new Decimal(r.base_opening || 0);
      const priorDr = new Decimal(r.prior_debit || 0);
      const priorCr = new Decimal(r.prior_credit || 0);
      const openingSigned =
        normalBalance === 'debit'
          ? baseOpen.plus(priorDr).minus(priorCr)
          : baseOpen.plus(priorCr).minus(priorDr);

      return {
        accountId: Number(r.account_id),
        accountCode: String(r.account_code),
        nameEn: String(r.name_en),
        nameBn: String(r.name_bn),
        typeKey: String(r.type_key) as AccountTypeKey,
        normalBalance,
        openingBalance: roundMoney(openingSigned),
        periodDebit: roundMoney(r.period_debit || 0),
        periodCredit: roundMoney(r.period_credit || 0),
      };
    });

    const computed = computeTrialBalance(input);
    return {
      fromDate,
      toDate,
      currencyCode: 'BDT',
      ...computed,
    };
  }

  async getProfitAndLoss(params: { fromDate?: string; toDate?: string }) {
    const fromDate = params.fromDate || `${new Date().getUTCFullYear()}-01-01`;
    const toDate = params.toDate || new Date().toISOString().slice(0, 10);

    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
        a.id AS account_id,
        a.account_code,
        a.name_en,
        a.name_bn,
        atp.type_key,
        a.normal_balance,
        COALESCE(SUM(CASE WHEN je.status = 'posted' AND je.entry_date >= ? AND je.entry_date <= ? THEN jel.debit_amount ELSE 0 END), 0) AS period_debit,
        COALESCE(SUM(CASE WHEN je.status = 'posted' AND je.entry_date >= ? AND je.entry_date <= ? THEN jel.credit_amount ELSE 0 END), 0) AS period_credit
      FROM accounts a
      JOIN account_groups ag ON ag.id = a.account_group_id
      JOIN account_types atp ON atp.id = ag.account_type_id
      LEFT JOIN journal_entry_lines jel ON jel.account_id = a.id
      LEFT JOIN journal_entries je ON je.id = jel.journal_entry_id
      WHERE a.is_posting_allowed = 1 AND atp.type_key IN ('income', 'expense')
      GROUP BY a.id, a.account_code, a.name_en, a.name_bn, atp.type_key, a.normal_balance
      ORDER BY a.account_code ASC`,
      [fromDate, toDate, fromDate, toDate],
    );

    const tb = computeTrialBalance(
      rows.map((r) => ({
        accountId: Number(r.account_id),
        accountCode: String(r.account_code),
        nameEn: String(r.name_en),
        nameBn: String(r.name_bn),
        typeKey: String(r.type_key) as AccountTypeKey,
        normalBalance: String(r.normal_balance) as NormalBalance,
        openingBalance: 0,
        periodDebit: roundMoney(r.period_debit || 0),
        periodCredit: roundMoney(r.period_credit || 0),
      })),
    );

    return {
      fromDate,
      toDate,
      currencyCode: 'BDT',
      ...computeProfitAndLoss(tb.rows),
    };
  }

  async getBalanceSheet(params: { asOfDate?: string }) {
    const asOfDate = params.asOfDate || new Date().toISOString().slice(0, 10);
    const tb = await this.getTrialBalance({ fromDate: '1970-01-01', toDate: asOfDate });
    const pnl = computeProfitAndLoss(tb.rows);
    const bs = computeBalanceSheet(tb.rows, pnl.netProfit);

    return {
      asOfDate,
      currencyCode: 'BDT',
      currentPeriodNetProfit: pnl.netProfit,
      ...bs,
    };
  }

  async getCashFlowStatement(params: { fromDate?: string; toDate?: string }) {
    const fromDate = params.fromDate || `${new Date().getUTCFullYear()}-01-01`;
    const toDate = params.toDate || new Date().toISOString().slice(0, 10);

    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
        je.id AS journal_entry_id,
        je.entry_number,
        je.entry_date,
        je.source_type,
        je.voucher_type,
        je.description,
        a.account_code,
        a.name_en AS account_name_en,
        jel.debit_amount,
        jel.credit_amount
      FROM journal_entry_lines jel
      JOIN journal_entries je ON je.id = jel.journal_entry_id
      JOIN accounts a ON a.id = jel.account_id
      WHERE je.status = 'posted'
        AND je.entry_date >= ? AND je.entry_date <= ?
        AND a.account_subtype IN ('cash', 'bank')
        AND a.account_code IN ('1010', '1020', '1030', '1040', '1050')
      ORDER BY je.entry_date ASC, je.id ASC`,
      [fromDate, toDate],
    );

    let operatingIn = new Decimal(0);
    let operatingOut = new Decimal(0);
    let investingIn = new Decimal(0);
    let investingOut = new Decimal(0);
    let financingIn = new Decimal(0);
    let financingOut = new Decimal(0);

    const breakdown: Array<{
      category: 'operating' | 'investing' | 'financing';
      sourceType: string;
      entryNumber: string;
      entryDate: string;
      description: string;
      inflow: number;
      outflow: number;
    }> = [];

    for (const r of rows) {
      const src = String(r.source_type || '');
      if (r.voucher_type === 'contra' || src === 'account_transfer') continue; // Internal cash/bank transfers net to 0
      const inflow = new Decimal(r.debit_amount || 0);
      const outflow = new Decimal(r.credit_amount || 0);

      let cat: 'operating' | 'investing' | 'financing' = 'operating';
      if (src.includes('fixed_asset')) {
        cat = 'investing';
        investingIn = investingIn.plus(inflow);
        investingOut = investingOut.plus(outflow);
      } else if (src.includes('equity') || src.includes('loan')) {
        cat = 'financing';
        financingIn = financingIn.plus(inflow);
        financingOut = financingOut.plus(outflow);
      } else {
        operatingIn = operatingIn.plus(inflow);
        operatingOut = operatingOut.plus(outflow);
      }

      breakdown.push({
        category: cat,
        sourceType: src,
        entryNumber: String(r.entry_number),
        entryDate: String(r.entry_date).slice(0, 10),
        description: String(r.description),
        inflow: roundMoney(inflow),
        outflow: roundMoney(outflow),
      });
    }

    const opNet = operatingIn.minus(operatingOut);
    const invNet = investingIn.minus(investingOut);
    const finNet = financingIn.minus(financingOut);
    const netChange = opNet.plus(invNet).plus(finNet);

    return {
      fromDate,
      toDate,
      currencyCode: 'BDT',
      operating: {
        inflows: roundMoney(operatingIn),
        outflows: roundMoney(operatingOut),
        net: roundMoney(opNet),
      },
      investing: {
        inflows: roundMoney(investingIn),
        outflows: roundMoney(investingOut),
        net: roundMoney(invNet),
      },
      financing: {
        inflows: roundMoney(financingIn),
        outflows: roundMoney(financingOut),
        net: roundMoney(finNet),
      },
      netCashChange: roundMoney(netChange),
      lines: breakdown,
    };
  }

  async getAccountLedger(accountId: number, params: { fromDate?: string; toDate?: string }) {
    const accRows = await queryRows<RowDataPacket[]>(
      `SELECT a.*, ag.name_en AS group_name_en, ag.name_bn AS group_name_bn, atp.type_key
       FROM accounts a
       JOIN account_groups ag ON ag.id = a.account_group_id
       JOIN account_types atp ON atp.id = ag.account_type_id
       WHERE a.id = ? LIMIT 1`,
      [accountId],
    );
    if (accRows.length === 0) return null;
    const acc = accRows[0];

    const fromDate = params.fromDate || '2000-01-01';
    const toDate = params.toDate || new Date().toISOString().slice(0, 10);

    const priorRows = await queryRows<RowDataPacket[]>(
      `SELECT
        COALESCE(SUM(jel.debit_amount), 0) AS dr,
        COALESCE(SUM(jel.credit_amount), 0) AS cr
       FROM journal_entry_lines jel
       JOIN journal_entries je ON je.id = jel.journal_entry_id
       WHERE jel.account_id = ? AND je.status = 'posted' AND je.entry_date < ?`,
      [accountId, fromDate],
    );

    const baseOpen = new Decimal(acc.opening_balance || 0);
    const priorDr = new Decimal(priorRows[0]?.dr || 0);
    const priorCr = new Decimal(priorRows[0]?.cr || 0);
    const normal = String(acc.normal_balance) as NormalBalance;
    let running =
      normal === 'debit'
        ? baseOpen.plus(priorDr).minus(priorCr)
        : baseOpen.plus(priorCr).minus(priorDr);
    const openingBalance = roundMoney(running);

    const entries = await queryRows<RowDataPacket[]>(
      `SELECT
        jel.id, je.id AS journal_entry_id, je.entry_number, je.voucher_type, je.entry_date,
        je.reference_number, je.description, jel.debit_amount, jel.credit_amount,
        jel.memo, jel.party_type, jel.party_id, jel.order_id, jel.production_job_id, jel.reconciled_flag
      FROM journal_entry_lines jel
      JOIN journal_entries je ON je.id = jel.journal_entry_id
      WHERE jel.account_id = ? AND je.status = 'posted'
        AND je.entry_date >= ? AND je.entry_date <= ?
      ORDER BY je.entry_date ASC, je.id ASC, jel.line_order ASC`,
      [accountId, fromDate, toDate],
    );

    const ledgerLines = entries.map((e) => {
      const dr = new Decimal(e.debit_amount || 0);
      const cr = new Decimal(e.credit_amount || 0);
      running = normal === 'debit' ? running.plus(dr).minus(cr) : running.plus(cr).minus(dr);
      return {
        id: Number(e.id),
        journalEntryId: Number(e.journal_entry_id),
        entryNumber: String(e.entry_number),
        voucherType: String(e.voucher_type),
        entryDate: String(e.entry_date).slice(0, 10),
        referenceNumber: e.reference_number ? String(e.reference_number) : null,
        description: String(e.memo || e.description),
        debitAmount: roundMoney(dr),
        creditAmount: roundMoney(cr),
        runningBalance: roundMoney(running),
        partyType: String(e.party_type),
        partyId: e.party_id ? Number(e.party_id) : null,
        orderId: e.order_id ? Number(e.order_id) : null,
        reconciled: Boolean(e.reconciled_flag),
      };
    });

    return {
      account: {
        id: Number(acc.id),
        accountCode: String(acc.account_code),
        nameEn: String(acc.name_en),
        nameBn: String(acc.name_bn),
        typeKey: String(acc.type_key),
        normalBalance: normal,
        currentBalance: roundMoney(acc.current_balance || 0),
      },
      fromDate,
      toDate,
      openingBalance,
      closingBalance: roundMoney(running),
      lines: ledgerLines,
    };
  }

  async getCustomerLedger(customerId: number, params: { fromDate?: string; toDate?: string }) {
    const custRows = await queryRows<RowDataPacket[]>(
      `SELECT id, customer_code, display_name, company_name, phone, email, current_balance, credit_limit, credit_status, credit_eligible
       FROM customers WHERE id = ? LIMIT 1`,
      [customerId],
    );
    if (custRows.length === 0) return null;
    const cust = custRows[0];

    const fromDate = params.fromDate || '2000-01-01';
    const toDate = params.toDate || new Date().toISOString().slice(0, 10);

    const lines = await queryRows<RowDataPacket[]>(
      `SELECT cl.*, je.entry_number, je.voucher_type
       FROM customer_ledgers cl
       JOIN journal_entries je ON je.id = cl.journal_entry_id
       WHERE cl.customer_id = ? AND cl.entry_date >= ? AND cl.entry_date <= ?
       ORDER BY cl.entry_date ASC, cl.id ASC`,
      [customerId, fromDate, toDate],
    );

    const unallocatedRows = await queryRows<RowDataPacket[]>(
      `SELECT COALESCE(SUM(unallocated_amount), 0) AS unalloc
       FROM payments
       WHERE customer_id = ? AND status IN ('verified', 'partially_refunded')`,
      [customerId],
    );

    return {
      customer: {
        id: Number(cust.id),
        customerCode: String(cust.customer_code),
        displayName: String(cust.display_name),
        companyName: cust.company_name ? String(cust.company_name) : null,
        phone: String(cust.phone || ''),
        email: cust.email ? String(cust.email) : null,
        currentBalance: roundMoney(cust.current_balance || 0),
        creditLimit: roundMoney(cust.credit_limit || 0),
        creditStatus: String(cust.credit_status || 'not_requested'),
        creditEligible: Boolean(cust.credit_eligible),
        unallocatedAdvanceBalance: roundMoney(unallocatedRows[0]?.unalloc || 0),
      },
      fromDate,
      toDate,
      lines: lines.map((l) => ({
        id: Number(l.id),
        journalEntryId: Number(l.journal_entry_id),
        entryNumber: String(l.entry_number),
        entryDate: String(l.entry_date).slice(0, 10),
        referenceType: String(l.reference_type),
        referenceNumber: l.reference_number ? String(l.reference_number) : null,
        orderId: l.order_id ? Number(l.order_id) : null,
        debitAmount: roundMoney(l.debit_amount || 0),
        creditAmount: roundMoney(l.credit_amount || 0),
        runningBalance: roundMoney(l.running_balance || 0),
        description: String(l.description),
      })),
    };
  }

  async getSupplierLedger(supplierId: number, params: { fromDate?: string; toDate?: string }) {
    const suppRows = await queryRows<RowDataPacket[]>(
      `SELECT id, supplier_code, company_name, contact_person, phone, email, current_balance, payment_terms
       FROM suppliers WHERE id = ? LIMIT 1`,
      [supplierId],
    );
    if (suppRows.length === 0) return null;
    const supp = suppRows[0];

    const fromDate = params.fromDate || '2000-01-01';
    const toDate = params.toDate || new Date().toISOString().slice(0, 10);

    const lines = await queryRows<RowDataPacket[]>(
      `SELECT sl.*, je.entry_number, je.voucher_type
       FROM supplier_ledgers sl
       JOIN journal_entries je ON je.id = sl.journal_entry_id
       WHERE sl.supplier_id = ? AND sl.entry_date >= ? AND sl.entry_date <= ?
       ORDER BY sl.entry_date ASC, sl.id ASC`,
      [supplierId, fromDate, toDate],
    );

    return {
      supplier: {
        id: Number(supp.id),
        supplierCode: String(supp.supplier_code),
        companyName: String(supp.company_name),
        contactPerson: supp.contact_person ? String(supp.contact_person) : null,
        phone: String(supp.phone || ''),
        currentBalance: roundMoney(supp.current_balance || 0),
        paymentTerms: supp.payment_terms ? String(supp.payment_terms) : null,
      },
      fromDate,
      toDate,
      lines: lines.map((l) => ({
        id: Number(l.id),
        journalEntryId: Number(l.journal_entry_id),
        entryNumber: String(l.entry_number),
        entryDate: String(l.entry_date).slice(0, 10),
        referenceType: String(l.reference_type),
        referenceNumber: l.reference_number ? String(l.reference_number) : null,
        purchaseOrderId: l.purchase_order_id ? Number(l.purchase_order_id) : null,
        debitAmount: roundMoney(l.debit_amount || 0),
        creditAmount: roundMoney(l.credit_amount || 0),
        runningBalance: roundMoney(l.running_balance || 0),
        description: String(l.description),
      })),
    };
  }

  async getReceivablesAging(asOfDate?: string) {
    const asOf = asOfDate || new Date().toISOString().slice(0, 10);
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
        si.id, si.invoice_number, si.customer_id, si.issue_date, si.due_date, si.due_amount,
        COALESCE(c.company_name, c.display_name, 'Walk-In Customer') AS party_name
      FROM sales_invoices si
      LEFT JOIN customers c ON c.id = si.customer_id
      WHERE si.invoice_type = 'commercial'
        AND si.invoice_status IN ('issued', 'partially_paid', 'overdue')
        AND si.due_amount > 0`,
    );

    const entries: AgingEntryInput[] = rows.map((r) => ({
      id: Number(r.id),
      documentNumber: String(r.invoice_number),
      partyId: Number(r.customer_id || 0),
      partyName: String(r.party_name),
      issueDate: String(r.issue_date).slice(0, 10),
      dueDate: r.due_date ? String(r.due_date).slice(0, 10) : null,
      outstandingAmount: roundMoney(r.due_amount || 0),
    }));

    return {
      asOfDate: asOf,
      currencyCode: 'BDT',
      ...computeAgingBuckets(entries, asOf),
    };
  }

  async getPayablesAging(asOfDate?: string) {
    const asOf = asOfDate || new Date().toISOString().slice(0, 10);
    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
        si.id, si.invoice_number, si.supplier_id, si.invoice_date, si.due_date,
        GREATEST(0, si.total_amount - COALESCE(si.paid_amount, 0) - COALESCE(si.credit_applied_amount, 0)) AS outstanding,
        s.company_name AS party_name
      FROM supplier_invoices si
      JOIN suppliers s ON s.id = si.supplier_id
      WHERE si.approval_status = 'approved'
        AND si.status NOT IN ('paid', 'cancelled')`,
    );

    const entries: AgingEntryInput[] = rows
      .filter((r) => Number(r.outstanding || 0) > 0)
      .map((r) => ({
        id: Number(r.id),
        documentNumber: String(r.invoice_number),
        partyId: Number(r.supplier_id),
        partyName: String(r.party_name),
        issueDate: String(r.invoice_date).slice(0, 10),
        dueDate: r.due_date ? String(r.due_date).slice(0, 10) : null,
        outstandingAmount: roundMoney(r.outstanding || 0),
      }));

    return {
      asOfDate: asOf,
      currencyCode: 'BDT',
      ...computeAgingBuckets(entries, asOf),
    };
  }

  async getOrderAndJobProfitability(params: { fromDate?: string; toDate?: string }) {
    const fromDate = params.fromDate || '2000-01-01';
    const toDate = params.toDate || new Date().toISOString().slice(0, 10);

    const rows = await queryRows<RowDataPacket[]>(
      `SELECT
        o.id AS order_id,
        o.order_number,
        o.customer_name_snapshot,
        o.status_key,
        o.payment_status,
        o.total_amount,
        o.discount_amount,
        o.tax_amount,
        o.paid_amount,
        o.due_amount,
        DATE(o.created_at) AS order_date,
        COALESCE(SUM(CASE WHEN pcr.cost_stage = 'recorded_operational' AND pcr.cost_category IN ('paper', 'ink', 'plates', 'finishing_materials', 'packaging') THEN pcr.amount ELSE 0 END), 0) AS material_cost,
        COALESCE(SUM(CASE WHEN pcr.cost_stage = 'recorded_operational' AND pcr.cost_category = 'wastage' THEN pcr.amount ELSE 0 END), 0) AS wastage_cost,
        COALESCE(SUM(CASE WHEN pcr.cost_stage = 'recorded_operational' AND pcr.cost_category = 'labor' THEN pcr.amount ELSE 0 END), 0) AS labor_cost,
        COALESCE(SUM(CASE WHEN pcr.cost_stage = 'recorded_operational' AND pcr.cost_category = 'outsourced' THEN pcr.amount ELSE 0 END), 0) AS outsourced_cost,
        COALESCE(SUM(CASE WHEN pcr.cost_stage = 'recorded_operational' AND pcr.cost_category = 'overhead' THEN pcr.amount ELSE 0 END), 0) AS overhead_cost
      FROM orders o
      LEFT JOIN production_jobs pj ON pj.order_id = o.id
      LEFT JOIN production_cost_records pcr ON pcr.production_job_id = pj.id
      WHERE DATE(o.created_at) >= ? AND DATE(o.created_at) <= ?
        AND o.status_key NOT IN ('cancelled', 'draft')
      GROUP BY o.id
      ORDER BY o.created_at DESC
      LIMIT 200`,
      [fromDate, toDate],
    );

    const items = rows.map((r) => {
      const prof = computeOrderProfitability({
        orderTotalRevenue: Number(r.total_amount || 0),
        discountAmount: Number(r.discount_amount || 0),
        taxAmount: Number(r.tax_amount || 0),
        directMaterialCost: Number(r.material_cost || 0),
        wastageCost: Number(r.wastage_cost || 0),
        laborCost: Number(r.labor_cost || 0),
        outsourcedCost: Number(r.outsourced_cost || 0),
        overheadCost: Number(r.overhead_cost || 0),
      });

      return {
        orderId: Number(r.order_id),
        orderNumber: String(r.order_number),
        customerName: String(r.customer_name_snapshot || 'Customer'),
        orderDate: String(r.order_date).slice(0, 10),
        statusKey: String(r.status_key),
        paymentStatus: String(r.payment_status),
        paidAmount: roundMoney(r.paid_amount || 0),
        dueAmount: roundMoney(r.due_amount || 0),
        materialCost: roundMoney(r.material_cost || 0),
        wastageCost: roundMoney(r.wastage_cost || 0),
        laborCost: roundMoney(r.labor_cost || 0),
        outsourcedCost: roundMoney(r.outsourced_cost || 0),
        overheadCost: roundMoney(r.overhead_cost || 0),
        ...prof,
      };
    });

    const summary = items.reduce(
      (acc, x) => ({
        totalNetRevenue: roundMoney(new Decimal(acc.totalNetRevenue).plus(x.netRevenue)),
        totalProductionCost: roundMoney(new Decimal(acc.totalProductionCost).plus(x.totalProductionCost)),
        totalGrossMargin: roundMoney(new Decimal(acc.totalGrossMargin).plus(x.grossMarginAmount)),
      }),
      { totalNetRevenue: 0, totalProductionCost: 0, totalGrossMargin: 0 },
    );

    return {
      fromDate,
      toDate,
      currencyCode: 'BDT',
      summary,
      items,
    };
  }

  async getWipAndInventoryValuation() {
    const [policyRow] = await queryRows<RowDataPacket[]>(
      `SELECT setting_value FROM settings WHERE setting_key = 'inventory_valuation_method' LIMIT 1`,
    );
    const valuationMethod = policyRow?.setting_value ? String(policyRow.setting_value) : 'unconfigured';

    const glAccounts = await queryRows<RowDataPacket[]>(
      `SELECT account_code, name_en, name_bn, current_balance
       FROM accounts WHERE account_code IN ('1200', '1210', '1220', '1230', '1240', '2030', '5010', '5050')
       ORDER BY account_code ASC`,
    );

    const stockTotal = await queryRows<RowDataPacket[]>(
      `SELECT
        COALESCE(SUM(quantity_on_hand), 0) AS total_qty,
        COALESCE(SUM(valuation_amount), 0) AS total_valuation
       FROM stock_balances`,
    );

    return {
      valuationMethod,
      isValuationConfigured: valuationMethod !== 'unconfigured' && valuationMethod.trim() !== '',
      currencyCode: 'BDT',
      subledgerInventoryValuation: roundMoney(stockTotal[0]?.total_valuation || 0),
      totalUnitsOnHand: Number(stockTotal[0]?.total_qty || 0),
      glBalances: glAccounts.map((a) => ({
        accountCode: String(a.account_code),
        nameEn: String(a.name_en),
        nameBn: String(a.name_bn),
        currentBalance: roundMoney(a.current_balance || 0),
      })),
    };
  }
}

export const accountingReportsService = new AccountingReportsService();
