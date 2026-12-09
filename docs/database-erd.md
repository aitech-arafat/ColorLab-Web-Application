# ColorLab Printers — Entity Relationship Diagrams (ERD)

All diagrams below match the implemented SQL migrations (`0001`–`0017`).

## 1. High-Level System ERD

```mermaid
erDiagram
    users ||--o{ role_user : assigned
    roles ||--o{ role_user : includes
    roles ||--o{ permission_role : grants
    permissions ||--o{ permission_role : mapped
    users ||--o| customers : profile
    users ||--o| staff_profiles : employment

    categories ||--o{ products : categorizes
    products ||--o{ pricing_rules : configured_by
    customers ||--o{ carts : owns
    customers ||--o{ orders : places
    orders ||--o{ order_items : contains
    orders ||--o{ design_requests : artwork
    orders ||--o{ payments : settled_by
    orders ||--o{ production_jobs : produces
    orders ||--o{ shipments : ships_via

    production_jobs ||--o{ job_cards : creates
    inventory_items ||--o{ stock_balances : stored_in
    inventory_items ||--o{ stock_movements : tracks
    suppliers ||--o{ purchase_orders : supplies
    purchase_orders ||--o{ goods_receipts : receives

    accounts ||--o{ journal_entry_lines : posts
    journal_entries ||--o{ journal_entry_lines : balances
    orders ||--o| sales_invoices : billed_by
```

## 2. Module Group ERDs

### A. Authentication, RBAC & Customers (Modules 01–03)

```mermaid
erDiagram
    users {
        bigint id PK
        char uuid UK
        varchar email UK
        varchar password_hash
        enum status
    }
    roles {
        bigint id PK
        varchar role_key UK
        varchar name_en
        varchar name_bn
    }
    permissions {
        bigint id PK
        varchar permission_key UK
        varchar module_key
    }
    customers {
        bigint id PK
        bigint user_id FK
        varchar customer_code UK
        enum customer_type
        bigint customer_group_id FK
    }
    users ||--o{ role_user : has
    roles ||--o{ role_user : links
    roles ||--o{ permission_role : grants
    permissions ||--o{ permission_role : belongs
    users ||--o| staff_profiles : staff
    users ||--o{ user_sessions : sessions
    users ||--o{ email_verification_tokens : verify
    users ||--o{ password_reset_tokens : reset
    users ||--o| customers : links
    customer_groups ||--o{ customers : groups
    customers ||--o{ customer_addresses : addresses
    customers ||--o{ customer_notes : notes
```

### B. Catalog, Pricing Engine & Shopping Cart (Modules 04–06)

```mermaid
erDiagram
    categories ||--o{ categories : subcategories
    categories ||--o{ products : contains
    products ||--o{ product_translations : localized
    products ||--o{ product_images : gallery
    products ||--o{ product_options : options
    product_options ||--o{ option_values : choices
    products ||--o{ product_variants : variants
    products ||--o{ product_specifications : specs
    products ||--o{ pricing_rules : rules
    pricing_rules ||--o{ pricing_rule_versions : versions
    pricing_rules ||--o{ quantity_tiers : tiers
    paper_types ||--o{ paper_rates : gsm_rates
    printing_machines ||--o{ printing_rates : click_rates
    finishing_options ||--o{ finishing_rates : rates
    carts ||--o{ cart_items : items
    coupons ||--o{ carts : applies
```

### C. Orders, Artwork & Payments (Modules 07–09)

```mermaid
erDiagram
    order_statuses ||--o{ orders : state
    custom_quotes ||--o{ custom_quote_items : items
    custom_quotes ||--o{ orders : converts
    orders ||--o{ order_items : lines
    order_items ||--o{ order_item_options : options
    orders ||--o{ order_status_history : history
    orders ||--o{ order_notes : notes
    orders ||--o{ order_adjustments : adjustments
    orders ||--o| order_cancellations : cancelled
    orders ||--o{ design_requests : artwork_req
    artwork_stages ||--o{ design_requests : stage
    design_requests ||--o{ order_files : files
    design_requests ||--o{ artwork_revision_requests : revisions
    design_requests ||--o{ artwork_approvals : approvals
    payment_methods ||--o{ payments : method
    orders ||--o{ payments : paid
    payments ||--o{ payment_allocations : allocates
    payments ||--o| payment_receipts : receipt
    payments ||--o{ payment_refunds : refunds
```

### D. Production, Inventory, Suppliers & Purchases (Modules 10–13)

```mermaid
erDiagram
    production_jobs ||--o{ job_cards : cards
    production_stages ||--o{ job_cards : stage
    job_cards ||--o{ production_tasks : tasks
    job_cards ||--o{ production_schedules : schedule
    job_cards ||--o{ production_material_requirements : materials
    job_cards ||--o{ quality_control_records : qc
    job_cards ||--o{ rework_records : rework
    job_cards ||--o{ wastage_records : wastage
    inventory_categories ||--o{ inventory_items : classifies
    measurement_units ||--o{ inventory_items : measures
    inventory_items ||--o{ stock_balances : balances
    warehouses ||--o{ stock_balances : stores
    inventory_items ||--o{ stock_movements : ledger
    suppliers ||--o{ purchase_orders : supplies
    purchase_orders ||--o{ purchase_order_items : lines
    purchase_orders ||--o{ goods_receipts : receipts
    purchase_orders ||--o{ supplier_invoices : invoices
    purchase_orders ||--o{ purchase_payments : payments
    purchase_orders ||--o{ purchase_returns : returns
```

### E. Accounting, Delivery & Notifications (Modules 14–16)

```mermaid
erDiagram
    account_types ||--o{ account_groups : groups
    account_groups ||--o{ accounts : contains
    financial_periods ||--o{ journal_entries : period
    journal_entries ||--o{ journal_entry_lines : lines
    accounts ||--o{ journal_entry_lines : ledger
    orders ||--o| sales_invoices : invoice
    sales_invoices ||--o{ credit_notes : credit
    supplier_invoices ||--o{ debit_notes : debit
    customers ||--o{ customer_ledgers : ledger
    suppliers ||--o{ supplier_ledgers : ledger
    delivery_statuses ||--o{ shipments : status
    delivery_methods ||--o{ shipments : method
    delivery_zones ||--o{ shipments : zone
    shipments ||--o{ shipment_items : items
    shipments ||--o{ delivery_attempts : attempts
    users ||--o{ notifications : receives
    notification_queue ||--o{ notification_delivery_logs : attempts
```
