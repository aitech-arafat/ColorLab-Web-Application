# ColorLab Printers — Payment Management & Invoicing Architecture (Phase 12)

## 1. Overview
Phase 12 delivers production-grade payment collection, verification, official receipt generation, commercial and proforma invoicing, refund maker-checker controls, cash register sessions, and operational cash/bank/MFS account management for **ColorLab Printers** (`BDT ৳`, `Asia/Dhaka`, bilingual English/Bengali).

## 2. Payment Channels & Operational Accounts
- Supported channels: **Cash Counter**, **Bank Transfer**, **bKash**, **Nagad**, **Rocket**, **Upay**, **Cheque**, and **SSLCommerz** (gateway integration readiness).
- Every operational `payment_accounts` record links directly to its corresponding Chart of Accounts GL ledger (`1010` Cash in Hand, `1020` Bank Main, `1030` bKash, `1031` Nagad, `1032` Rocket, `1033` Upay, `1040` Undeposited Cheques).
- Gateway API and webhook secrets are **never** stored in MySQL (`payment_gateway_configs.credentials_status` remains `'unconfigured'` until secrets are configured strictly in `process.env`).

## 3. Customer Payment Proof Submission & Verification Workflow
1. **Customer Portal (`POST /api/v1/customer/payments`)**:
   - Accepts order-linked or advance/on-account payments with optional payment slip/screenshot upload (validated by magic bytes: PDF/PNG/JPG/WebP, max 5MB, stored in private confined storage outside public web root).
   - Flags duplicate transaction references (`duplicate_ref_flag`) automatically for Accounts review.
   - Creates payment in `pending_verification` status — never posts to GL or marks orders paid until verified.
2. **Accounts Verification (`POST /api/v1/admin/payments/:id/verify`)**:
   - Locks payment row (`FOR UPDATE`), allocates `CLP-RCP-` official receipt number, posts balanced double-entry journal (`Dr Cash/Bank/MFS` / `Cr Accounts Receivable 1100` or `Customer Advance Liability 2110`), allocates payment against sales invoice/order, updates `orders.paid_amount` and `orders.payment_status`, and emits customer notification.
3. **Counter Payment (`POST /api/v1/admin/payments`)**:
   - Authorized cashiers/accountants can record walk-in counter receipts directly with immediate verification, receipt issuance, and optional cash register session linkage.

## 4. Commercial Sales & Proforma Invoicing
- **Proforma Invoice (`CLP-PI-`)**: Non-posting commercial estimate/quotation invoice for corporate procurement & advance collection.
- **Commercial Sales Invoice (`CLP-INV-`)**: Enforces anti-overbilling checks against order value; issuing posts balanced GL entries (`Dr Accounts Receivable 1100` / `Cr Printing Sales Revenue 4010` + `Delivery Charge Income 4020` + `Output VAT/Tax Payable 2200` if applicable) and updates `customer_ledgers`.
- **A4 Printable HTML/PDF Templates**: Bilingual English/Bengali HTML-escaped print templates for Sales Invoices, Proforma Invoices, Payment Receipts, and Accounting Vouchers.

## 5. Maker-Checker Refunds & Cash Registers
- **Refunds (`CLP-RFD-`)**: Strictly separated into `request` (`payments.refund`) -> `approve` (`payments.approve_refund`, self-approval blocked except `super_admin`) -> `complete` (`payments.execute_refund`), which posts reversal GL entries and updates order/invoice balances.
- **Cash Registers (`CLP-REG-`)**: Tracks opening balance, counter cash inflows/outflows, counted closing cash, and variance (`counted - expected`).
