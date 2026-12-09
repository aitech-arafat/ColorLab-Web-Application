# COLORLAB PRINTERS
## Complete Software Requirements Specification (SRS) & Master Development Blueprint

**Edition:** Standalone Node.js / MySQL master specification

**Project Name:** ColorLab Printers  
**Business Name:** ColorLab Printers  
**Website:** https://colorlabprinters.com  
**Business Address:** Laksam Bypass, Cumilla, Bangladesh  
**Contact Number:** 01575820538  
**Project Type:** Printing ERP + E-Commerce Web Application  
**Development Approach:** Google AI Studio + Visual Studio Code  
**Architecture:** Modular Monolith  
**Backend:** Node.js + Express.js + TypeScript  
**Frontend:** React + TypeScript  
**Database:** MySQL (administered through phpMyAdmin)  
**Hosting Target:** Shared Hosting / cPanel  
**Primary Currency:** Bangladeshi Taka (BDT / ৳)  
**Supported Languages:** English and বাংলা  

---

# 1. PROJECT OVERVIEW

ColorLab Printers will be a complete web-based printing business management platform combining:

1. Professional Printing Business Website
2. Online Printing E-Commerce
3. Dynamic Printing Price Calculator
4. Customer Management
5. Order Management
6. Artwork and File Management
7. Printing Production Management
8. Inventory and Stock Management
9. Supplier and Purchase Management
10. Accounting and Financial Management
11. Delivery Management
12. Reports and Analytics
13. Staff and Role Management

The platform must manage the complete business process, starting from a customer visiting the website and placing a printing order, through payment, artwork approval, production, quality control, delivery, and final accounting.

The application must be professional, secure, scalable, responsive, and suitable for a real printing business.

---

# 2. TECHNOLOGY STACK AND DEVELOPMENT ENVIRONMENT

| Layer | Technology |
|---|---|
| Development | Google AI Studio + VS Code |
| Frontend | React, TypeScript, Vite, Tailwind CSS, React Router |
| Backend | Node.js, Express.js, TypeScript |
| Database | MySQL, InnoDB, utf8mb4 |
| Database access | mysql2/promise, parameterized SQL, typed repositories |
| Database administration | phpMyAdmin (local XAMPP and production cPanel) |
| Schema management | Versioned SQL migrations and essential seeders |
| Authentication | Server-side sessions stored in MySQL; secure cookies |
| Validation | Zod or equivalent typed server-side validation |
| API | JSON REST API /api/v1 |
| Testing | Vitest or equivalent, Supertest, browser end-to-end tests |
| PDF generation | Node-compatible PDF library with Bengali font support |
| Dependencies | npm with committed lockfiles |
| Production | Owner-managed Node.js-enabled cPanel and MySQL |

No PHP/Laravel backend, Prisma, external database, mandatory paid service, Firebase, Supabase, PostgreSQL or SQLite substitution. phpMyAdmin is an administration interface, not the database or API. Browser clients must never connect directly to MySQL.

### Compatibility gate

The owner confirms Node.js is available in cPanel. Verify actual supported Node.js LTS versions, npm installation, application startup file, assigned port/socket, routing, restart mechanism, MySQL version and privileges, storage, memory, upload limits, SSL and cron support. Do not assume SSH, root, Docker, Redis or persistent workers. Select package versions compatible with the verified runtime. Do not claim compatibility until tested.

### Development workflow

Use Google AI Studio to implement and test the React and Express application. Use its supported runtime and same-origin API routing or a development proxy. If MySQL is unavailable in preview, report database readiness honestly; test with local XAMPP MySQL or a securely configured development database. Never expose production MySQL publicly to make preview work. Never substitute mock business data or claim unexecuted tests passed. Export source to VS Code for local testing and production builds when necessary.

Use server-only configuration for database host, port, name, username, password and session secrets. Use HTTPS in production. Compile React and TypeScript before deployment; no Vite development server in production.

---

# 3. SYSTEM ARCHITECTURE

Use a maintainable **Modular Monolith Architecture**. Do not use microservices.

The application consists of two clearly separated code areas:

1. **Frontend:** React + TypeScript + Vite + Tailwind CSS. This provides the public website, customer dashboard, and staff/admin interface.
2. **Backend:** Node.js + Express.js + TypeScript REST API. This owns authentication, authorization, business rules, validation, pricing calculations, file access, and all database operations.

### Project structure

```text
colorlab-printers/
  frontend/
    src/{app,components,layouts,pages,features,services,hooks,routes,i18n,types}/
    public/
    package.json
    vite.config.ts
  backend/
    src/{config,modules,controllers,services,repositories,middleware,validators,routes,errors,utils}/
    src/app.ts
    src/server.ts
    database/migrations/
    database/seeds/
    tests/
    package.json
    tsconfig.json
    .env.example
  docs/
  deployment/
  README.md
  .gitignore
```

Keep a single Express backend. Separate routes, validation, authorization, business services and typed repositories. Use a mysql2 connection pool and parameterized queries; allowlist dynamic identifiers and sort fields. Use the same acquired connection for all statements in a transaction and release it in finally. Validate returned data and preserve DECIMAL values as strings or decimal objects, not binary floating point.

Expose unauthenticated `/api/v1/health` for process liveness and `/api/v1/ready` for actual database readiness, without sensitive diagnostics. Return HTTP 503 when required dependencies are unavailable.

### Backend modules

- Authentication
- User Management
- Customer Management
- Product Management
- Pricing Engine
- Shopping Cart
- E-Commerce Orders
- Artwork Management
- Payment Management
- Production Management
- Inventory Management
- Supplier Management
- Purchase Management
- Accounting
- Delivery Management
- Notification Management
- Reports
- System Settings

### API conventions

- Prefix all API routes with `/api/v1`.
- Return consistent JSON responses and appropriate HTTP status codes.
- Validate all inputs on the backend.
- Apply authentication and permission middleware to protected routes.
- Paginate large lists and support server-side filtering/search.
- Keep business logic in services/actions rather than large controllers.
- Document endpoints and authentication behavior.
- Do not trust totals, prices, roles, or ownership identifiers submitted by the browser.

### Database architecture

Use the MySQL database created in the user's cPanel account. Versioned SQL migrations manage schema changes; mysql2/promise provides database access. Keep foreign keys, indexes, constraints, transactions, and decimal-safe financial calculations.

Do not put database credentials in React, browser storage, public JavaScript bundles, or source control.

---

# 4. USER ROLES AND PERMISSIONS

Implement role-based access control (RBAC).

Initial roles:

1. Super Admin
2. Admin
3. Manager
4. Sales Executive
5. Designer
6. Production Manager
7. Production Staff
8. Inventory Manager
9. Accountant
10. Delivery Staff
11. Customer

### Super Admin

- Full system access
- Manage all users and roles
- Manage permissions
- Manage system settings
- Access all financial and business reports
- Manage products, prices, orders, production, inventory, and accounting

### Admin

- Manage day-to-day business operations
- Manage customers and orders
- Manage products and pricing
- Manage staff according to assigned permissions
- View operational reports

### Manager

- Manage assigned departments
- Monitor orders and production
- View department reports

### Sales Executive

- Manage customer information
- Create customer orders
- Prepare quotations
- Follow up on orders
- View assigned sales information

### Designer

- View assigned artwork tasks
- Download customer artwork
- Upload revised designs
- Submit designs for customer approval

### Production Manager

- Create and manage job cards
- Assign production tasks
- Manage production stages
- Monitor production progress

### Production Staff

- View assigned tasks
- Update production progress
- Report wastage and production issues

### Inventory Manager

- Manage inventory
- Manage paper and materials
- Record stock movements
- Manage suppliers and purchases

### Accountant

- Manage payments
- Manage income and expenses
- Manage financial transactions
- View financial reports

### Delivery Staff

- View assigned deliveries
- Update delivery status
- Record delivery confirmation

### Customer

- Register and log in
- Browse products
- Calculate printing prices
- Place orders
- Upload artwork
- Make payments
- Track orders
- Download invoices
- Manage profile and addresses

**Security requirement:** Permissions must be enforced on the backend through authorization policies or equivalent mechanisms. Hiding a button in the frontend is not sufficient security.

---

# 5. PUBLIC WEBSITE AND E-COMMERCE

Create a professional public-facing website for ColorLab Printers.

### Required Pages

- Home
- About Us
- Products
- Product Categories
- Services
- How It Works
- Contact Us
- FAQ
- Privacy Policy
- Terms and Conditions
- Login
- Registration

### Homepage

Include:

- Professional hero section
- Company introduction
- Main printing services
- Popular printing products
- Product categories
- Why Choose ColorLab Printers
- Order process
- Customer testimonials
- Contact information
- WhatsApp contact option
- Footer with useful links

### Product Categories

Create an editable category system.

Initial categories:

**1. Business & Corporate Printing**
- Business Card
- Letterhead
- Envelope
- Corporate Stationery
- Office Documents

**2. Marketing & Promotional Printing**
- Flyer
- Leaflet
- Poster
- Brochure
- Promotional Materials

**3. Election Printing**
- Election Poster
- Election Handbill
- Voter Slip
- Campaign Materials

**4. Publication Printing**
- Book
- Magazine
- Calendar
- Notebook
- Diary

**5. Packaging Printing**
- Shopping Bag
- Product Box
- Label
- Sticker
- Packaging Materials

**6. Customized Gifts**
- Mug
- T-Shirt
- Photo Frame
- Customized Gift Items

**7. Outdoor Printing**
- Banner
- Signboard
- Large Format Printing
- Outdoor Sticker

**8. General Printing**
- Color Document Printing
- Black & White Printing
- Document Photocopy
- Other Custom Printing

Admins must be able to add, edit, disable, delete, and reorder categories.

### Product Management

Each product should support:

- Product name in English
- Product name in Bengali
- Description in English
- Description in Bengali
- Category
- Product images
- Available sizes
- Available paper types
- GSM options
- Color options
- Single-side / Double-side printing
- Quantity options
- Finishing options
- Minimum quantity
- Custom quantity
- Pricing configuration
- Product status
- Featured product status
- SEO information

---

# 6. ADVANCED PRINTING PRICE CALCULATOR

This is one of the most important modules.

Build a dynamic, database-driven printing price calculator.

Customers should be able to select product specifications and receive an estimated price before placing an order.

### Configurable Pricing Factors

- Product type
- Paper type
- Paper GSM
- Paper size
- Custom dimensions
- Printing color
- Single-side printing
- Double-side printing
- Quantity
- Printing machine
- Plate or setup cost
- Paper cost
- Printing cost
- Labor cost
- Finishing cost
- Lamination
- Binding
- Cutting
- Design cost
- Wastage
- Packaging cost
- Delivery cost
- Profit margin
- Discount
- Optional tax

### Pricing Features

- Quantity-based pricing tiers
- Minimum order charge
- Custom size calculation
- Custom quotation requests
- Product-specific pricing formulas
- Optional finishing charges
- Configurable setup charges
- Configurable wastage percentages
- Configurable profit margins
- Promotional discounts

### Admin Pricing Management

Admins must be able to configure pricing rules without editing source code.

The system must support changes to paper prices, printing rates, finishing rates, labor costs, and profit margins.

Do not hardcode actual business prices.

All actual rates must be configurable from the admin panel.

### Pricing Accuracy

- Use decimal-safe calculations.
- Use DECIMAL database columns for money.
- Perform authoritative calculations on the backend.
- Never trust prices submitted by the frontend.
- Save a complete pricing snapshot with each order.
- Existing orders must retain their original confirmed prices even when future pricing rules change.

If a product requires manual quotation, the calculator should clearly explain that the final price will be confirmed by the sales team.

---

# 7. CUSTOMER DASHBOARD

Each registered customer should have a personal dashboard.

### Dashboard Features

- Overview
- Total Orders
- Pending Orders
- Completed Orders
- Recent Orders
- Order Tracking
- Artwork Upload
- Artwork Approval
- Payment History
- Invoices
- Saved Addresses
- Profile Settings
- Password Change
- Notifications

### Customer Order Tracking

Display the current order status and a timeline of completed and pending stages.

Customers should be able to see meaningful updates without accessing internal staff-only information.

---

# 8. SHOPPING CART AND ORDER MANAGEMENT

### Shopping Cart

- Add products
- Edit specifications
- Change quantity
- Remove products
- Recalculate price
- Apply coupons
- Show subtotal
- Show discounts
- Show delivery charge
- Show final total

### Checkout

Collect:

- Customer information
- Delivery address
- Contact number
- Product specifications
- Artwork files
- Payment method
- Order notes

Allow guest checkout only if enabled by an administrator.

### Order Number

Generate unique order numbers and tracking IDs.

### Order Status Workflow

Use a controlled workflow with the following statuses:

1. Pending
2. Confirmed
3. Awaiting Artwork
4. Artwork Review
5. Artwork Approved
6. Payment Pending
7. Paid / Verified
8. Production Queued
9. Printing
10. Finishing
11. Quality Check
12. Ready for Delivery
13. Dispatched
14. Delivered
15. Completed

Additional statuses:

- Cancelled
- Rejected
- On Hold
- Refunded

Record every status change with the responsible user, date, time, and notes.

Prevent unauthorized or invalid status transitions.

---

# 9. ARTWORK AND FILE MANAGEMENT

Customers must be able to upload artwork for printing orders.

### Requirements

- Support common image formats.
- Support PDF files.
- Validate file types and file sizes.
- Allow multiple files per order.
- Store original files securely.
- Prevent unauthorized file access.
- Allow authorized staff to download files.
- Support revised artwork uploads.
- Maintain file version history.
- Record who uploaded each file.
- Record upload timestamps.

### Artwork Approval

The workflow should support:

1. Customer Upload
2. Designer Review
3. Design Revision
4. Customer Preview
5. Customer Approval
6. Production Approval

Customers should be able to approve or request changes to submitted artwork.

Store approval history and timestamps.

---

# 10. ADMIN DASHBOARD

Build a professional, responsive admin dashboard.

### Dashboard Overview

Display:

- Total Revenue
- Total Orders
- Pending Orders
- Orders in Production
- Completed Orders
- Total Customers
- Inventory Alerts
- Outstanding Payments
- Monthly Revenue
- Monthly Expenses
- Recent Orders
- Recent Activities

Dashboard statistics must be calculated from actual database records, not dummy values.

### Admin Modules

- Dashboard
- Orders
- Customers
- Products
- Categories
- Pricing
- Quotations
- Artwork
- Production
- Job Cards
- Inventory
- Suppliers
- Purchases
- Payments
- Accounting
- Delivery
- Staff
- Roles & Permissions
- Reports
- Notifications
- Website Settings
- System Settings
- Audit Logs

The admin should be able to manage these modules according to assigned permissions.

---

# 11. PRODUCTION MANAGEMENT ERP

This module will manage the internal printing production process.

### Job Card Management

Each confirmed production order should have a job card.

Job card information:

- Job Card Number
- Order Number
- Customer
- Product
- Quantity
- Paper Specification
- Printing Specification
- Artwork Reference
- Production Deadline
- Assigned Staff
- Production Notes
- Current Stage

### Production Stages

1. Pre-Press
2. Design Approval
3. Plate / Setup
4. Printing
5. Cutting
6. Lamination
7. Binding / Finishing
8. Quality Check
9. Packaging
10. Ready for Dispatch

### Production Features

- Assign jobs to staff
- Track stage progress
- Record start and completion times
- Record material usage
- Record wastage
- Record production issues
- Add internal notes
- View pending production tasks
- Monitor delayed jobs
- View production history

The system should support products with different production workflows.

---

# 12. INVENTORY MANAGEMENT

Manage printing materials and business stock.

### Inventory Categories

- Paper
- Ink
- Toner
- Plates
- Lamination Materials
- Binding Materials
- Packaging Materials
- Other Consumables

### Inventory Features

- Add inventory items
- Edit inventory items
- Track current stock
- Record stock purchases
- Record stock consumption
- Record wastage
- Stock adjustments
- Low-stock alerts
- Stock movement history
- Supplier management
- Inventory valuation

### Stock Movement Types

- Purchase In
- Production Consumption
- Wastage
- Stock Adjustment
- Return
- Transfer

Every stock movement must be recorded with date, quantity, user, and reference.

Do not silently change stock balances without creating a stock movement record.

---

# 13. SUPPLIER AND PURCHASE MANAGEMENT

### Supplier Management

Store:

- Supplier Name
- Contact Person
- Phone
- Email
- Address
- Opening Balance
- Current Balance
- Notes

### Purchase Management

- Create purchase orders
- Add purchase items
- Record quantities
- Record unit prices
- Record discounts
- Record purchase expenses
- Receive stock
- Track supplier payments
- Manage outstanding balances
- View purchase history

Purchases should be linked to inventory movements and accounting transactions where applicable.

---

# 14. ACCOUNTING AND FINANCIAL MANAGEMENT

Build an integrated accounting module.

### Financial Features

- Income Management
- Expense Management
- Customer Receivables
- Supplier Payables
- Payment Records
- Cash Transactions
- Bank Transactions
- Account Management
- Customer Ledger
- Supplier Ledger
- Financial Transactions
- Journal Entries
- Profit & Loss
- Cash Flow
- Financial Summary

### Expense Categories

Allow administrators to create expense categories, such as:

- Paper Purchase
- Ink Purchase
- Electricity
- Employee Salary
- Rent
- Machine Maintenance
- Transportation
- Packaging
- Other Expenses

### Accounting Rules

- Use reliable double-entry accounting principles for financial journals.
- Use DECIMAL values for financial amounts.
- Prevent duplicate financial postings.
- Link financial transactions to their source records.
- Maintain an audit trail.
- Do not silently delete posted financial transactions.
- Correct posted entries using proper reversal or adjustment records.
- Ensure reports reconcile with transaction records.

Do not treat order revenue as received cash until payment is actually recorded.

---

# 15. PAYMENT MANAGEMENT

Support configurable payment methods.

Possible methods:

- Cash
- Bank Transfer
- bKash
- Nagad
- Rocket
- Other configured payment methods

### Payment Features

- Record customer payments
- Verify manual payments
- Track partial payments
- Track outstanding balances
- Issue payment receipts
- Record refunds
- Link payments with orders
- Maintain payment history

Online payment gateway integration should be implemented only after selecting and configuring a supported provider.

Never store sensitive card information directly.

---

# 16. DELIVERY MANAGEMENT

### Delivery Features

- Delivery address
- Delivery method
- Delivery charge
- Delivery zone
- Assigned delivery staff
- Dispatch date
- Expected delivery date
- Delivery status
- Delivery notes
- Delivery confirmation

### Delivery Status

- Pending
- Ready for Dispatch
- Dispatched
- In Transit
- Delivered
- Failed Delivery
- Returned

Delivery status changes must be logged.

Delivery charges should be configurable by administrators.

---

# 17. NOTIFICATION SYSTEM

Implement a notification system for customers and staff.

### Notification Events

- New Order
- Order Confirmed
- Artwork Required
- Artwork Uploaded
- Artwork Approved
- Payment Received
- Payment Verified
- Production Started
- Production Completed
- Ready for Delivery
- Order Dispatched
- Order Delivered
- Low Inventory
- New Purchase
- Important System Alerts

Initially implement in-app notifications.

Email, SMS, and WhatsApp notifications can be added through configurable integrations.

External notification integrations must use secure API credentials stored outside source control.

---

# 18. BILINGUAL SYSTEM

The application must support:

- English
- বাংলা

Requirements:

- Language switcher
- Translated interface labels
- Translated validation messages
- Translated notifications
- Product names in both languages
- Product descriptions in both languages
- Appropriate date and number formatting

The user should be able to select their preferred language.

Do not translate database identifiers, source code variables, or technical internal names.

All Bengali text must display correctly with suitable fonts.

---

# 19. REPORTS AND ANALYTICS

Create reports based on actual database records.

### Sales Reports

- Daily Sales
- Weekly Sales
- Monthly Sales
- Yearly Sales
- Product-wise Sales
- Customer-wise Sales
- Sales Executive-wise Sales

### Order Reports

- Pending Orders
- Completed Orders
- Cancelled Orders
- Delayed Orders
- Orders by Status

### Production Reports

- Production Summary
- Staff Performance
- Job Completion Time
- Production Wastage
- Delayed Production

### Inventory Reports

- Current Stock
- Low Stock
- Stock Movement
- Purchase History
- Material Consumption

### Financial Reports

- Income
- Expenses
- Profit & Loss
- Customer Receivables
- Supplier Payables
- Cash Flow
- Account Ledger

### Export

Where appropriate, support:

- PDF
- Excel
- CSV
- Print-friendly reports

Reports must respect user permissions and date filters.

---

# 20. DATABASE ARCHITECTURE

Design a normalized relational database with proper relationships, foreign keys, indexes, constraints, and migration files.

Use a migration ledger with unique versions, checksums, applied timestamps and failure state. Apply ordered immutable SQL files using a controlled runner and a dedicated connection. Test fresh installation and upgrades on a separate MySQL database. Use prepared statements for all user-controlled values; allowlist dynamic identifiers. Use a decimal arithmetic library for monetary calculations, explicit rounding rules and transactional locking/idempotency for stock and accounting postings. Maintain database-backed sessions and supporting workflow history tables.

The following are initial table groups. Add supporting tables where necessary.

### Users and Access Control

- users
- roles
- permissions
- role_user
- permission_role
- customer_addresses
- staff_profiles

### Products

- categories
- products
- product_translations
- product_images
- product_options
- option_values
- product_variants

### Pricing

- pricing_rules
- paper_types
- paper_rates
- printing_rates
- finishing_rates
- quantity_tiers
- custom_quotes

### E-Commerce

- carts
- cart_items
- orders
- order_items
- order_item_options
- order_files
- payments
- invoices
- coupons

### Production

- job_cards
- production_stages
- production_tasks
- production_logs
- machines
- wastage_records

### Inventory

- inventory_items
- stock_movements
- suppliers
- purchase_orders
- purchase_order_items
- stock_adjustments

### Accounting

- accounts
- transactions
- journal_entries
- journal_entry_lines
- expenses
- income_entries
- customer_ledgers
- supplier_ledgers

### Delivery

- shipments
- delivery_zones

### System

- notifications
- notification_logs
- settings
- audit_logs

This is a starting point, not a restriction. The final schema must be based on the approved ERD and actual business workflows.

### Database Rules

- Use DECIMAL(12,2) or a suitable larger precision for money.
- Use foreign keys where appropriate.
- Add indexes for frequently searched columns.
- Use unique constraints for order numbers and tracking IDs.
- Use transactions for operations that update related financial or inventory records.
- Use soft deletes where appropriate.
- Preserve order pricing snapshots.
- Preserve product specification snapshots.
- Protect original customer artwork files.
- Maintain audit logs for important actions.
- Avoid duplicate stock or accounting entries.

---

# 21. SECURITY REQUIREMENTS

Security is mandatory.

Implement:

- Secure authentication
- Strong password hashing
- Role-based authorization
- Backend permission checks
- CSRF protection
- Input validation
- Output escaping
- Secure file uploads
- File type and size validation
- Rate limiting
- Secure session configuration
- Protection against SQL injection
- Protection against XSS
- Protection against unauthorized access
- Secure password reset
- Audit logging
- Database backup procedures
- Secure environment variables

Never commit `.env` files, API keys, passwords, or database credentials to Git.

Production requirements:

- APP_ENV=production
- APP_DEBUG=false
- HTTPS enabled
- Secure cookie configuration
- Correct file permissions
- Secure database credentials
- Regular backups

---

# 22. UI/UX DESIGN GUIDELINES

Create a modern, clean, professional interface suitable for a printing company.

### Brand Style

Primary Color: Navy Blue — #142B4A  
Secondary Color: Orange — #F28C28  
Background: Light Gray — #F7F8FA  

Use a consistent design system.

### Design Requirements

- Professional typography
- Clear navigation
- Responsive layouts
- Modern dashboard cards
- Clean data tables
- Search and filters
- Useful empty states
- Loading indicators
- Form validation feedback
- Confirmation dialogs
- Consistent buttons
- Accessible color contrast

### Responsive Support

The application must work properly on:

- Desktop
- Laptop
- Tablet
- Mobile

The admin panel should be optimized for desktop while remaining usable on mobile.

The public website and customer dashboard must be fully responsive.

Do not use random colors or inconsistent layouts across modules.

---

# 23. HOSTING AND DEPLOYMENT — OWNER-MANAGED CPANEL

The production application runs on the owner's Node.js-enabled cPanel account with its own MySQL database. Verify the hosting compatibility gate in Section 2 before release.

### Deployment sequence

1. Build React static assets and compile backend TypeScript using compatible Node.js and npm versions. Run tests and prepare a release ZIP with lockfiles, migrations, seeders, startup file, assets and instructions; exclude secrets and development records.
2. Upload and extract into a private application root outside public_html where supported. Serve only intended public assets through Express or the provider's supported routing configuration. Never serve source, environment files, migrations, private artwork or backups as static files.
3. Create a MySQL database and database user through cPanel; assign required privileges. Use phpMyAdmin for administration. Use exact provider-supplied host and prefixed names.
4. Configure the cPanel Node.js application, domain mapping, supported runtime, startup file and provider-assigned port/socket. Install production dependencies using the host-supported npm process. Start/restart the application and verify HTTPS.
5. Configure a unique first-install setup secret through server-side environment settings before exposing the installer. Open `/install` and complete the guided setup.
6. Verify installation lock, real database connectivity, admin login, public site, file access and critical workflows. Configure backups, restore testing, logging, SMTP and supported scheduled tasks.

Use server-only DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, SESSION_SECRET and NODE_ENV configuration. Persist installer configuration securely in a private writable location if the host permits; otherwise document the owner-controlled cPanel environment setup. Do not assume an application can modify hosting environment variables itself. Fail closed if configuration cannot be saved.

The Node.js runtime must remain available through the hosting application manager; no local computer, AI Studio preview or Vite server is required in production. Do not require root, Docker, Redis, PM2, SSH or permanent background workers. Use supported cron or bounded database-backed jobs where appropriate. Document resource limits and any unresolved hosting constraints.

---

# 23A. WEB-BASED INSTALLATION WIZARD — MANDATORY

ColorLab Printers must include a professional, browser-based installation wizard inspired by the guided installation experience of products such as Ultimate POS. This is a core product requirement, not an optional enhancement.

The user will upload a prepared production package to their own cPanel hosting account, open the domain in a browser, and complete the installation through a guided wizard. The installer must configure the application and connect it to the MySQL database created in cPanel.

The installer must be designed for a non-technical website owner. Use clear instructions, progress indication, helpful validation messages, and a professional responsive interface.

### Installer workflow

**Step 1 — Welcome**
- Show ColorLab Printers branding and product name.
- Explain what information the user needs before starting.
- Show the installation steps and an explicit Start Installation action.
- State that the user needs a cPanel-created MySQL database and database user.

**Step 2 — Server Requirements**
- Check the actual Node.js version against the selected runtime and dependency requirements.
- Check required Node.js dependencies and startup configuration.
- Check private configuration, storage, upload and log directories for required permissions.
- Check that the application release contains its required production dependencies and compiled frontend assets.
- Check hosting resource limits and configured upload limits.
- Display each check as Passed, Warning, or Failed, with a plain-language explanation and a suggested fix.
- Block installation for critical failures. Do not pretend a check passed if it was not actually performed.

**Step 3 — Database Configuration**
- Provide fields for:
  - Database host
  - Database port (with a sensible default, but editable)
  - Database name
  - Database username
  - Database password
- Explain that the database and user must first be created in cPanel and assigned the necessary privileges.
- Do not assume the database host is `localhost`; accept the exact host value supplied by the hosting provider.
- Test the connection using the supplied details and show a clear success or actionable error message.
- Never display the password after submission, write it to logs, or expose it to frontend JavaScript beyond the secure form submission.
- Do not allow the browser to connect directly to MySQL. The installer must submit credentials to a protected server-side installation endpoint.

**Step 4 — Database Installation**
- Show the database name and a clear explanation that the installer will create the application's required tables.
- Run approved versioned SQL migrations using the application migration runner and mysql2/promise.
- Seed only essential baseline data, such as the initial roles and permissions, required system settings, and supported workflow definitions.
- Do not insert fabricated business transactions, customers, orders, inventory balances, prices, or financial records.
- Use safe transaction and failure-handling practices where supported. If a migration cannot be rolled back safely, explain the recovery process instead of claiming that it can.
- Prevent accidental repeated installation or duplicate seeding.
- Never drop, overwrite, or erase existing database tables or records automatically. If the target database is not empty or contains conflicting tables, stop and explain the issue. Require an explicit, separately confirmed recovery procedure before any destructive action.

**Step 5 — Super Administrator Account**
- Collect the first Super Admin's name, email address, and password, plus password confirmation.
- Validate the email and enforce a strong password policy.
- Create the initial Super Admin securely using a maintained password hashing library (Argon2id or bcrypt with appropriate parameters).
- Assign only the intended initial Super Admin role and permissions.
- Do not provide a hardcoded default password or public default administrator account.
- Do not allow public registration to create another Super Admin.

**Step 6 — Business Information and Initial Settings**
- Allow the installer to confirm or enter:
  - Business name
  - Website name / application title
  - Business email (optional)
  - Contact number
  - Business address
  - Default language (English or বাংলা)
  - Currency (BDT / ৳)
  - Time zone
- Prefill known project defaults where appropriate, but allow the owner to review and edit them.
- Do not invent tax rates, product prices, printing rates, payment gateway credentials, or other financial configuration.
- Save settings through the application's normal configuration/settings services.

**Step 7 — Installation Review and Completion**
- Summarize the installation results without revealing secrets.
- Verify database connectivity, migration state, Super Admin creation, required storage directories, and application key/configuration readiness.
- Provide a link to the public website and a link to the admin login page.
- Explain any optional setup still required, such as email SMTP, payment gateway credentials, scheduled tasks, or backup configuration.

### Installer security requirements

- Require an owner-only bootstrap secret configured outside the public web root before first access; rate-limit verification and never log the secret. Do not allow an anonymous visitor to claim a fresh installation.
- Use a cross-process installation lock and a durable migration ledger. MySQL DDL can implicitly commit; record partial failures, verify migration checksums and provide a safe owner-controlled recovery path. Never claim full rollback of DDL.
- Do not accept arbitrary SQL or executable commands from the browser. Restrict database hosts to owner-approved hosting configuration. Store credentials only in protected server-side configuration; never return them to the browser.
- Initialize the database pool only after valid configuration is available. Ensure restart-safe installation state and fail closed if state is inconsistent.


- The installer must run only when the application is not yet installed.
- Use a server-side installation state marker stored outside the public web root where possible, with database state as an additional check.
- After successful installation, create an installation lock that cannot be bypassed by deleting a public-facing file alone.
- Disable all installer routes and endpoints after successful installation.
- Reopening `/install` after completion must show a safe “Already Installed” page with no database credentials or sensitive configuration.
- Never provide a public reset/reinstall button.
- Require CSRF protection, strict server-side validation, rate limiting where practical, and secure session handling.
- Do not expose stack traces, SQL credentials, environment contents, or detailed server paths to visitors.
- Never write database passwords or other secrets into application logs.
- Protect against concurrent installer requests and repeated submissions.
- Ensure the installer cannot be used to create additional privileged accounts after setup.
- Do not store installer credentials in local storage, session storage, URLs, or browser-readable files.
- Use HTTPS in production. Warn the user if installation is attempted over an insecure connection.
- Provide a documented, owner-controlled recovery procedure for legitimate reinstall or migration scenarios; do not make destructive recovery publicly accessible.

### cPanel installation package requirements

Prepare a release package that a beginner can upload and install using the cPanel-managed Node.js runtime, without relying on Google AI Studio preview.

The package must include:
- Compiled Node.js/Express production application files and startup entry point
- Production package manifest and lockfile, with dependencies installed through the supported cPanel npm workflow
- Compiled React/Vite production assets
- Versioned SQL migrations and essential seeders
- The secure web installer
- A deployment/readme guide with cPanel-specific steps
- No `.env` file containing development or production secrets
- No test credentials, debug data, or fabricated production records

The deployment guide must explain:
1. How to create a MySQL database and database user in cPanel.
2. How to assign database privileges.
3. Where to upload the release package.
4. How to configure the cPanel Node.js application root, startup file, npm dependencies, domain mapping and owner-only setup secret.
5. How to open the domain and run the installation wizard.
6. How to complete installation and access the admin panel.
7. How to configure optional SMTP, cron jobs, backups, and payment integrations.

The installer must not install npm packages from the internet at runtime. Compile assets before upload and install production dependencies through the supported cPanel workflow before opening the installer. Do not require shell access during the browser installation flow.

### Installer acceptance tests

- A clean compatible hosting account can complete installation through the browser.
- Missing Node.js dependencies, incompatible runtime and permission problems are reported accurately.
- Valid cPanel MySQL credentials connect successfully.
- Invalid database credentials produce a safe, understandable error.
- Required migrations and essential seeders run without creating demo business data.
- The first Super Admin can log in after installation.
- The installation lock prevents a second installation.
- Installer routes cannot be used after setup.
- Existing non-empty databases are not silently erased or overwritten.
- The installer works on mobile, tablet, and desktop.
- No secret is exposed in HTML, JavaScript bundles, URLs, logs, or error pages.


---

# 24. DEVELOPMENT ROADMAP — 18 CONTROLLED PHASES

| Phase | Deliverable |
|---|---|
| 00 | Blueprint audit, hosting compatibility, architecture decisions and ERD plan |
| 01 | React/Express foundation, API routing, environment configuration and preview |
| 02 | Complete MySQL schema, ERD, versioned SQL migrations and essential seeds |
| 03 | Authentication, email verification, password reset, 11 roles and RBAC |
| 04 | Professional bilingual public website and design system |
| 05 | Product categories, specifications, images and management |
| 06 | Database-driven pricing engine and quotations |
| 07 | Cart, checkout, order management and controlled transitions |
| 08 | Secure artwork uploads, versioning and approval |
| 09 | Admin ERP dashboard, customer portal and customer management |
| 10 | Production management, job cards, tasks and wastage |
| 11 | Inventory, stock movements, suppliers and purchases |
| 12 | Payments, invoices, double-entry accounting and ledgers |
| 13 | Delivery management and tracking |
| 14 | Notifications, reports, analytics, audit logs and settings |
| 15 | Secure Ultimate POS-style installation wizard |
| 16 | Integration, security, performance, responsive and acceptance testing |
| 17 | Production release ZIP, cPanel deployment and live verification |

At every phase, inspect existing code, preserve working features, implement real functionality, run available tests and update requirement traceability. Report completed, partial, blocked and not-run items separately. Do not advance without owner instruction. Do not confuse a visible page with a working feature.

---

# 25. TESTING AND ACCEPTANCE CRITERIA

Every phase must be tested before moving to the next phase.

### General Testing

- Application starts successfully.
- Database connection works.
- Migrations run successfully.
- No major console errors.
- No unexpected server errors.
- Forms validate correctly.
- Responsive layouts work.

### Authentication Testing

- Users can register and log in.
- Unauthorized users cannot access protected pages.
- Role restrictions work on the backend.
- Password reset works.

### Pricing Testing

- Prices are calculated on the backend.
- Quantity tiers work correctly.
- Discounts are calculated correctly.
- Invalid specifications are rejected.
- Order pricing snapshots are preserved.

### Order Testing

- Orders can be created.
- Order numbers are unique.
- Status transitions are controlled.
- Order history is recorded.
- Customers cannot access another customer's private orders.

### Inventory Testing

- Stock increases after valid purchases.
- Stock decreases after recorded consumption.
- Wastage is recorded.
- Duplicate stock movements are prevented.

### Accounting Testing

- Financial transactions are recorded correctly.
- Journal entries balance.
- Duplicate postings are prevented.
- Reports reconcile with source transactions.

### Final Acceptance

The application is considered ready only when the agreed modules work with real database records, required tests pass, security checks are complete, and the deployment process has been verified.

Do not use dummy or hardcoded data as a substitute for working business functionality.

---

# 26. GOOGLE AI STUDIO DEVELOPMENT RULES

Google AI Studio must follow these instructions throughout the project.

1. Read the entire `blueprint.md` before making architectural decisions.
2. The project name is **ColorLab Printers**. Never rename it or use “ColorLab PrintFlow”.
3. The approved blueprint is the single source of truth for business scope and workflows.
4. Do not generate the entire application in one response or one prompt.
5. Work phase by phase and preserve completed work.
6. Before each phase, explain the implementation plan and files to be created or changed.
7. Do not redesign or regenerate the entire application when asked to implement a specific feature.
8. Do not replace working pages with generic templates, demo dashboards, or repeated starter layouts.
9. Do not use mock data as a substitute for real backend/database functionality.
10. Do not add Firebase, Supabase, Firestore, or another external database. The production database is the user's cPanel MySQL database.
11. Do not put MySQL credentials in frontend code, prompts, public files, or browser storage.
12. Build a React + TypeScript + Vite frontend and a separate Express.js REST API backend.
13. Use `/api/v1` for backend API routes.
14. Verify Node.js/npm/MySQL compatibility with the actual hosting plan before committing to deployment assumptions.
15. Node.js hosting is owner-confirmed; verify its actual runtime and limits. Do not assume Redis, Docker, SSH or background workers are available.
16. Keep business logic and authoritative calculations in the backend.
17. Enforce all permissions on the backend.
18. Validate all important inputs on the backend.
19. Use database migrations, foreign keys, indexes, and transactions where appropriate.
20. Use decimal-safe financial calculations and preserve order pricing snapshots.
21. Write tests for important business logic and API permissions.
22. Run relevant tests after implementation and fix errors before declaring completion.
23. Keep the public website, customer dashboard, and admin interface responsive on desktop, tablet, and mobile.
24. All Bengali text must be sharp, correctly spelled, and fully readable.
25. Never invent business prices, financial figures, inventory balances, or customer records.
26. Never expose secrets or commit `.env` files.
27. Never overwrite or delete completed features, project files, or user data without explicit approval.
28. Update documentation when architecture or behavior changes.
29. Explain technical decisions, errors, and required user actions in beginner-friendly language.
30. When a task requires credentials or hosting access, explain exactly where the user should enter them securely; never ask them to paste passwords into chat.
31. Clearly distinguish implemented features from placeholders, planned features, and untested features.
32. Do not claim deployment is complete until the application has been tested on the user's actual domain and hosting account.

### UI quality and consistency rules

- Create a distinctive, professional printing-business platform, not a generic admin template.
- Establish a consistent design system and reusable components before building all modules.
- Do not repeat the same page layout for unrelated modules without adapting the information architecture to each workflow.
- Use realistic, purposeful page hierarchy, typography, spacing, tables, filters, forms, and empty states.
- Keep the public storefront visually distinct from the ERP/admin interface while maintaining consistent branding.
- Do not use decorative controls that do nothing.
- Every visible action must work or be clearly marked as not yet implemented.
- Test layouts at common mobile, tablet, laptop, and desktop widths.

---

# 27. REQUIRED PROJECT DOCUMENTATION

Maintain the following documentation as the project grows:

- docs/blueprint.md
- docs/architecture.md
- docs/database-design.md
- docs/erd.md
- docs/installation.md
- docs/development-roadmap.md
- docs/deployment.md
- docs/user-guide.md
- docs/testing.md
- docs/changelog.md

Also maintain a root-level `AI_STUDIO_RULES.md` containing persistent development instructions.

Documentation must reflect the actual implemented application, not just the original plan.

---

# 28. INITIAL INSTRUCTION TO GOOGLE AI STUDIO

After reading this blueprint, do not start coding immediately.

First:

1. Review the actual hosting plan details supplied by the user; do not pretend to inspect cPanel without access.
2. Verify Node.js, npm, MySQL, startup configuration, SSH, cron and routing compatibility against the hosting plan.
3. Check current official Node.js and selected dependency requirements.
4. Identify hosting compatibility risks and explain them.
5. Review the React frontend + Express.js REST API architecture.
6. Prepare a complete module breakdown.
7. Prepare the MySQL database relationship design.
8. Prepare an ERD.
9. Prepare the frontend/backend folder structure.
10. Prepare a phase-by-phase implementation checklist.
11. Prepare a secure cPanel deployment and database-connection plan.
12. Explain all important technical decisions in beginner-friendly language.

Present the architecture, ERD, implementation plan, hosting compatibility checklist, and identified risks for review.

**Wait for explicit approval before generating the full application or making major architectural changes.**

The user is a beginner and does not have professional programming experience. Explain commands, file locations, changes, and errors in simple language. Prefer complete files and precise instructions over unexplained code fragments.

---

# FINAL PROJECT OBJECTIVE

Build **ColorLab Printers** as a complete, professional, bilingual printing business website, E-Commerce platform, and ERP system using Google AI Studio for AI-assisted development.

It must connect customer ordering, dynamic printing quotations, artwork approval, production, inventory, accounting, payments, and delivery into one integrated application.

The production frontend must call the Express.js API backend, which connects to the MySQL database in the user's own purchased cPanel hosting account. After uploading the prepared release package, the owner must be able to complete first-time setup through a secure, responsive, Ultimate POS-style browser installation wizard. The final system must be secure, maintainable, fully responsive, database-driven, and deployable on the verified capabilities of that hosting plan.

**Project Name: ColorLab Printers**