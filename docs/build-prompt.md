# Build Prompt — DG Set Service, Trading & Rental Management System

> Copy everything below this line into your AI app builder (Claude Code, Lovable, Bolt, Cursor, etc.).

---

## 1. Role & Goal

You are a senior full-stack engineer and product designer. Build a **modern, fast, fully responsive (desktop, tablet, mobile) web application** that runs an Indian **Diesel Generator (DG) set company** with **three business lines: Service, Trading (parts sales), and Rental**. The company has **multiple branches**, each with its own **warehouse/inventory**, staff and document numbering.

Every piece of work starts as a **Lead**. The lead is then converted into one of three job types, and each job type follows its own workflow (defined in section 5). Closed jobs flow automatically to the **Accounts team** for invoicing.

The app must feel smooth and premium, like Linear, Notion or Zoho One: fast page loads, few clicks, keyboard shortcuts on desktop and thumb-friendly layouts on mobile.

## 2. Tech Stack (default, change if needed)

- **Frontend:** Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui, TanStack Table, React Hook Form + Zod, Recharts for charts
- **Backend:** Next.js server actions / API routes (or NestJS if separated), PostgreSQL + Prisma ORM
- **Auth:** Email/mobile + password with OTP option, role-based access control (RBAC) and branch scoping
- **Files:** S3-compatible storage for photos, signatures and PDFs
- **PDF:** Server-side PDF generation for Job Card, FSR, Delivery Challan, Invoice and Quotation (branded templates)
- **PWA:** Installable on mobile/tablet, offline support for the Engineer app (section 9)
- **Notifications:** In-app + Email + WhatsApp/SMS (provider pluggable)
- Clean architecture, seed data, and unit tests for all workflow/state transitions

## 3. Users, Roles & Branch Scoping

| Role | Access |
|---|---|
| Super Admin / Owner | All branches, all modules, settings, approvals |
| Branch Manager | Everything within own branch(es), approvals |
| Sales / CRM Executive | Leads, quotations, customers |
| Service Coordinator | Service job cards, engineer assignment, scheduling |
| Service Engineer / Technician | Own assigned jobs only (mobile-first), FSR, parts consumption |
| Store Keeper | Inventory, GRN, issues, challans, stock transfers |
| Rental Coordinator | Rental fleet, rental job cards, returns |
| Accounts | Invoice queue, invoices, payments, outstanding, credit notes |

- A user can belong to one or more branches. All lists and reports filter by the **active branch** (branch switcher in the header). Super Admin gets an "All Branches" view.
- Permissions are configurable per role (view/create/edit/delete/approve per module).

## 4. Masters (Setup Data)

- **Company & Branches:** name, GSTIN per branch, address, state (for GST place of supply), logo, bank details, document prefixes
- **Warehouses:** one or more per branch (Main Store, Service Van stock, etc.)
- **Customers:** company/individual, GSTIN, multiple contacts, **multiple sites/locations** with addresses and GPS, credit limit, payment terms
- **Customer Equipment Register (installed DG sets):** make (Cummins, Kirloskar, Mahindra, Escorts, etc.), model, kVA rating, engine serial no., alternator serial no., controller, installation date, warranty/AMC status, running hours history. Every service job is linked to a specific DG set.
- **Items / Parts:** code, name, category (filters, oil, spares, batteries, AVR, etc.), HSN, GST rate, UOM, purchase & sale price, reorder level, serial/batch tracking flag, compatible DG models
- **Service Charge Catalogue:** visit charges, labour charges, PM charges, overhauling, commissioning, etc. with SAC code and GST
- **Rental Fleet (company-owned DG sets):** asset code, make/model, kVA, serials, home branch, current location, hour meter, status, purchase cost, standard rental rates (daily/monthly/hourly)
- **Engineers:** skills, branch, mobile, availability
- **Vendors/Suppliers**, **Tax settings (GST)**, **Payment terms**, **Lead sources**

## 5. Core Workflows (from the business process notes)

### 5.0 Lead (starting point for everything)
- Capture: customer (new or existing), site, contact, requirement, **Lead Type = Service / Trading / Rental**, source (call, walk-in, WhatsApp, website, reference), priority, assigned to, follow-up date.
- Pipeline (Kanban + list): `New → Contacted → Quotation Sent → Won (Converted) / Lost` with lost reason.
- Optional quotation from the lead (PDF, email/WhatsApp share).
- **"Convert" button** creates the matching job card **automatically, with an auto-generated number linked to the Lead No.** One lead can create multiple jobs if needed.

### 5.A Service Job Card
1. **Auto-create Service Job Card No. against the Lead No.**
2. Select customer site + DG set from the equipment register (or add new). Job sub-type: Breakdown, Preventive Maintenance, AMC Visit, Warranty, Installation & Commissioning, Overhauling, Inspection.
3. **Assign task to Engineer(s)**: date/time slot, priority. The engineer is notified on mobile. Show a calendar/board view of engineer workload.
4. **Add Service Charge lines and/or Parts lines (both optional).** Parts lines reserve stock from the branch warehouse.
5. **Create Delivery Challan (Service/Parts)** for parts sent to site. Stock is deducted on challan. Unused parts can be returned to stock.
6. **Engineer site visit (mobile):** check-in with GPS + time, before/after photos, readings (running hours, voltage, frequency, current/load, battery voltage, oil pressure, coolant temp), observations, work done, parts actually consumed, recommendations, next service due.
7. **Close the job only after the FSR (Field Service Report) is fully filled.** Required fields are enforced, plus customer name, **customer signature on screen** (or OTP confirmation). FSR PDF is auto-generated and shared with the customer.
8. **On closing, the job is automatically forwarded to the Accounts team, and a draft invoice is auto-created** from the service charge + parts lines (GST calculated automatically). Accounts reviews and finalizes. Warranty/AMC-covered jobs can be zero-billed or flagged.

Statuses: `Open → Assigned → In Progress → Work Done (FSR pending) → Closed → Sent to Accounts → Invoiced`, plus `On Hold` and `Cancelled` (with reason).

### 5.B Trading (Counter Sale Job Card)
1. **Auto-create Counter Sale Job Card No. against the Lead No.**
2. **Add all parts line items before dispatching the material.** Show live stock per warehouse, reserve stock, apply price/discount and GST.
3. Dispatch: generate **Delivery Challan** (with e-way bill details fields: transporter, vehicle no., e-way bill no.). Stock is deducted. Partial dispatch is supported.
4. **After dispatch, close the Counter Sale Job Card. It is automatically forwarded to the Accounts team** with a draft invoice.

Statuses: `Open → Items Added → Dispatched (Partial/Full) → Closed → Sent to Accounts → Invoiced`.

### 5.C Rental Job Card
1. **Auto-create Rental Job Card No. against the Lead.**
2. **Fill all details:** rental DG set(s) from fleet (show only **Available** units, filter by kVA/branch), customer site, rent amount & billing cycle (daily / monthly / hourly with minimum hours), start date, expected end date, security deposit, transport charges (to/from), operator charges, fuel responsibility, opening hour-meter reading, terms.
3. **Delivery Challan is created automatically once all details are saved** (returnable challan). The DG set status changes to **On Rent** and its location becomes the customer site.
4. **The job stays open until the DG set returns from site.** While open:
   - **Recurring rental invoices are auto-generated each billing cycle** and pushed to the Accounts queue (pro-rata for partial periods)
   - Reminders before cycle end, plus an overdue alert past the expected return date
   - Service visits on rented DGs can be logged against the rental job
   - Extension/rate change with history
5. **Return:** create a Return Challan, record closing hour-meter reading, inspection checklist, damage/shortage charges, fuel level. The DG set goes back to **Available** (or **Under Maintenance**). The final invoice (balance rent + damages − deposit adjustment) goes to Accounts. Then the job is closed.

Statuses: `Open → Dispatched / On Rent → Return Initiated → Returned → Closed → Final Invoiced`.

## 6. Accounts Module
- **Accounts Queue:** all jobs closed and forwarded (Service, Trading, Rental cycles), with filters by branch/type/age.
- **Auto-generated GST invoices:** CGST+SGST for intra-state and IGST for inter-state, based on branch state vs. place of supply. HSN/SAC summary. Amount in words. Bank details + QR on PDF.
- Edit/approve before final posting; once final, the invoice is locked (only a credit note can change it).
- Payments/receipts (full/partial, mode, reference), customer ledger, **outstanding & ageing report**, credit notes, security deposit tracking.
- Export to **Tally** (XML/Excel) and fields ready for **e-invoice (IRN) / e-way bill** integration.

## 7. Inventory (Multi-Branch)
- Stock per item per warehouse, with real-time **available = on hand − reserved**.
- Transactions (all create stock-ledger entries): Purchase Order → **GRN**, Issue via Delivery Challan, Return from site, **Inter-branch Stock Transfer** (transfer challan, in-transit status, receive at destination), Stock Adjustment (with approval and reason), Opening stock import (Excel).
- Serial/batch tracking where flagged; reorder level alerts; weighted-average valuation; stock ageing; item movement history.
- Barcode/QR label printing and scanning (mobile camera) for parts and rental DG assets.

## 8. Document Numbering (automatic, configurable)
Format: `{BRANCH}/{TYPE}/{FY}/{SEQ}`, with the Indian financial year running April–March and sequences resetting each FY, e.g.:
- Lead `DEL/LD/26-27/00012`
- Service Job Card `DEL/SJC/26-27/00045`
- Counter Sale `DEL/CS/26-27/00018`
- Rental Job Card `DEL/RJC/26-27/00007`
- Delivery Challan `DEL/DC/26-27/00102`, Invoice `DEL/INV/26-27/00230`

Every document shows its parent chain (Lead → Job Card → Challan → Invoice) as clickable links.

## 9. Engineer Mobile Experience (critical)
- Simple home screen: "Today's Jobs" cards with customer, site, DG set, map navigation link and call button.
- Start Job → check-in (GPS) → checklist → readings → photos → parts used → signature → submit FSR.
- **Works offline** and syncs when back online. Large touch targets and minimal typing (dropdowns, toggles, voice-to-text for remarks).

## 10. Dashboards & Reports
- **Owner/All-branch dashboard:** revenue by business line & branch, open jobs, pending invoices, outstanding, fleet utilization %, low-stock items.
- **Branch dashboard**, **Service dashboard** (open/overdue jobs, engineer productivity, avg. closure time, repeat breakdowns), **Rental dashboard** (fleet status: Available / On Rent / Maintenance / In Transit, units due for return, rental revenue), **Inventory dashboard**.
- Reports: lead conversion, job card register, FSR register, challan register, sales/invoice register, GST summary, stock ledger, stock valuation, outstanding ageing, AMC/warranty expiry, PM due list. All exportable to Excel/PDF with date and branch filters.

## 11. Cross-cutting Features
- **Global search** (Ctrl/Cmd+K) across leads, customers, job cards, DG serials, invoices
- Activity timeline + **audit log** on every record (who changed what, when)
- Comments and @mentions on job cards; attachments on any record
- Notifications: job assigned, FSR submitted, job sent to accounts, rental cycle due, DG return overdue, low stock, PM due
- WhatsApp/email sharing of quotation, FSR, challan, invoice PDFs
- **AMC contracts** module: contract period, number of visits, auto-scheduled PM visits as service job cards
- Bulk import (Excel) for customers, items, equipment and opening stock
- Soft delete, data validation, and approval rules (discount above X%, stock adjustment, invoice cancellation)

## 12. UI/UX Requirements
- **Responsive:** desktop (collapsible sidebar + data tables), tablet (compact sidebar, split views), mobile (bottom navigation bar, tables become cards, sticky action buttons, bottom sheets for forms).
- Clean modern design system: neutral background, one brand accent colour, consistent status badges (colour-coded per status), light and dark mode, skeleton loaders, optimistic updates, toast feedback, empty states with clear next actions.
- Multi-step forms with autosave of drafts; inline add (create a customer/site without leaving the job form).
- Fast tables: server-side pagination, column filters, saved views, sort, column visibility.
- Every job card has a **visual progress stepper** showing its workflow stage and the next action button (e.g., "Assign Engineer", "Create Challan", "Close Job", "Send to Accounts").
- Accessibility (WCAG AA), INR currency formatting (₹ 1,23,456.00), DD-MM-YYYY dates, IST timezone.

## 13. Data Model (minimum entities)
Branch, Warehouse, User, Role, Permission, Customer, CustomerContact, CustomerSite, Equipment (customer DG), RentalAsset (fleet DG), Item, ServiceCharge, Lead, Quotation, ServiceJobCard, CounterSaleJobCard, RentalJobCard (or one JobCard table with a `type` discriminator), JobLine (service/part), EngineerAssignment, FSR (+ readings, photos, signature), DeliveryChallan (+ lines, returnable flag), ReturnChallan, StockLedger, StockBalance, StockTransfer, PurchaseOrder, GRN, Invoice (+ lines, tax breakup), Payment, CreditNote, RentalBillingCycle, AMCContract, Notification, AuditLog, Attachment, NumberSeries.

Implement every workflow as an explicit **state machine** with allowed transitions, role checks and side effects (stock movement, challan creation, invoice draft, notifications), wrapped in DB transactions.

## 14. Build Plan (deliver in phases, each one working end-to-end)
1. Foundation: auth, RBAC, branches, masters, numbering, responsive app shell, design system
2. Leads + Service Job Card + Engineer mobile FSR + Delivery Challan + Accounts queue & GST invoice
3. Inventory (multi-warehouse, GRN, transfers, ledger) + Trading counter sale
4. Rental fleet + Rental Job Card + auto challan + recurring billing + returns
5. Dashboards, reports, AMC, notifications/WhatsApp, Tally export, offline PWA polish

Seed the database with realistic demo data (2–3 branches, 20 customers, 30 DG sets, 100 parts, 10 rental units, sample jobs in every status) so every screen can be demoed immediately.

Before writing code, show me the proposed database schema, folder structure and screen list for approval. Then build phase by phase.
