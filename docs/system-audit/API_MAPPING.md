# Web API • 17 December 2026

All 37 route files. Prefix the linked names with `/api/`. Direct tables and named functions are listed below. Nested data and triggers are covered in [Database mapping](DATABASE_MAPPING.md).

S means an approved user including staff and legacy cashier. M means admin or manager. A means admin. T includes temporary-password sessions. Split values mean read / write. These are source checks, not a live authorization test. Inactive-directory reads generally require M. Bank management reads require A with manage=1.

| Route | Methods | Access | Purpose | Tables and RPCs |
|---|---|---|---|---|
| [admin/users/create](../../apps/web/app/api/admin/users/create/route.ts) | POST | A | Approved account with temporary password | app_users |
| [admin/users](../../apps/web/app/api/admin/users/route.ts) | GET, PATCH | A | Pending, all and audit views. PATCH role, approval, reset or soft delete | admin_account_audit, app_users, app_sessions, admin_account_action |
| [auth/change-password](../../apps/web/app/api/auth/change-password/route.ts) | POST | T | Verify current password, replace hash | app_users |
| [auth/login](../../apps/web/app/api/auth/login/route.ts) | POST | Public | Check approval, issue session | app_users, app_sessions |
| [auth/logout](../../apps/web/app/api/auth/logout/route.ts) | POST | Cookie | Revoke current session | app_sessions |
| [auth/me](../../apps/web/app/api/auth/me/route.ts) | GET | T | User or null even on HTTP 200 | app_sessions, app_users |
| [auth/preferences](../../apps/web/app/api/auth/preferences/route.ts) | PATCH | S | Save UI language | app_users |
| [auth/register](../../apps/web/app/api/auth/register/route.ts) | POST | Public | Pending staff account | app_users |
| [bank-accounts](../../apps/web/app/api/bank-accounts/route.ts) | GET, POST, PATCH | M/A | Masked active list, admin manages full details | workshop_bank_accounts |
| [categories/image](../../apps/web/app/api/categories/image/route.ts) | POST, DELETE | M | Storage upload, association and removal | categories, subcategories |
| [categories](../../apps/web/app/api/categories/route.ts) | GET, POST, PATCH | S/M | Categories and subcategories | categories, subcategories |
| [categories/upload-image](../../apps/web/app/api/categories/upload-image/route.ts) | POST | M | Upload used by CategoriesManagement | categories, subcategories |
| [customer-advances](../../apps/web/app/api/customer-advances/route.ts) | GET, POST | M | Job receipts, outstanding credit and advance posting | jobs, customer_advances, invoices, record_customer_advance |
| [customers](../../apps/web/app/api/customers/route.ts) | GET, POST, PATCH | S/M | Directory and active status | customers |
| [dashboard](../../apps/web/app/api/dashboard/route.ts) | GET | S | Three business counts | customers, products, jobs |
| [expenses](../../apps/web/app/api/expenses/route.ts) | GET, POST | M | Local Phase 2 restriction. Up to 500 expenses including payments and events. Live version unchanged | expenses, create_workshop_expense, record_workshop_expense_payment, record_workshop_bank_transfer |
| [inventory/items](../../apps/web/app/api/inventory/items/route.ts) | GET | S | Piece codes, parent and availability | products, inventory_items, inventory_reservation_items, inventory_reservations |
| [inventory](../../apps/web/app/api/inventory/route.ts) | GET | S | Search balances up to 500 | products, inventory_balances |
| [invoices](../../apps/web/app/api/invoices/route.ts) | GET, POST | S/M | Up to 500 invoices with items, customer details, payments and events. Draft, issue, pay and void | invoices, create_workshop_invoice, issue_workshop_invoice, void_workshop_invoice, record_workshop_invoice_payment, record_workshop_bank_transfer |
| [job-types](../../apps/web/app/api/job-types/route.ts) | GET, POST, PATCH | S/M | Job type register | job_types |
| [jobs/details](../../apps/web/app/api/jobs/details/route.ts) | GET | M | Combined job activity and estimated profit | quotations, inventory_transactions, inventory_cut_batches, material_usage_records, worker_attendance, expenses, invoices, customer_advances, inventory_reservations, jobs |
| [jobs](../../apps/web/app/api/jobs/route.ts) | GET, POST, PATCH | S/M | Search, status and edits. 50 per page | customers, job_types, jobs |
| [jobs/team](../../apps/web/app/api/jobs/team/route.ts) | GET, POST, DELETE | M | Candidates, batch assign and remove membership | jobs, job_team_members, workshop_workers, app_users |
| [labour](../../apps/web/app/api/labour/route.ts) | GET, POST | M | Workers, attendance, advances, payroll runs and payments | workshop_workers, worker_attendance, worker_advances, payroll_runs, payroll_advance_allocations, create_workshop_worker, update_workshop_worker, record_workshop_worker_attendance, create_workshop_payroll_run, record_workshop_worker_advance, record_workshop_payroll_payment, record_workshop_bank_transfer |
| [material-cuts](../../apps/web/app/api/material-cuts/route.ts) | GET, POST | M | Cut batches, cost allocation and offcuts | inventory_cut_batches, inventory_cut_details, inventory_transactions, inventory_items, jobs, products, post_material_cut |
| [material-issues](../../apps/web/app/api/material-issues/route.ts) | GET, POST | M | Job issues and outstanding amounts | inventory_transactions, inventory_transaction_items, jobs, products, inventory_items, material_usage_items, post_material_issue |
| [material-receipts](../../apps/web/app/api/material-receipts/route.ts) | GET, POST | M | Receipts and eligible corrections. Pack RPC pending | inventory_transactions, inventory_transaction_items, inventory_receipt_corrections, products, suppliers, correct_individual_material_receipt, post_material_receipt, post_pack_receipt |
| [material-reservations](../../apps/web/app/api/material-reservations/route.ts) | GET, POST, PATCH | M | Reserve or release by piece or quantity | inventory_reservations, jobs, products, inventory_balances, inventory_reservation_items, inventory_reservation_events, inventory_items, inventory_transactions, reserve_inventory_for_job, release_inventory_reservation |
| [material-returns](../../apps/web/app/api/material-returns/route.ts) | GET, POST | M | Return issued pieces or quantity | inventory_transactions, inventory_transaction_items, jobs, products, inventory_items, post_material_return |
| [material-scrap](../../apps/web/app/api/material-scrap/route.ts) | GET, POST | M | Scrap register and balances in kg | material_scrap, products, material_scrap_sales, inventory_transaction_items, inventory_transactions, inventory_items, jobs, record_material_scrap |
| [material-scrap/sales](../../apps/web/app/api/material-scrap/sales/route.ts) | POST | M | Sales by weight | sell_material_scrap |
| [material-usage](../../apps/web/app/api/material-usage/route.ts) | GET, POST | M | Consume an issued quantity | material_usage_records, material_usage_items, inventory_transactions, jobs, products, inventory_items, post_material_usage |
| [products](../../apps/web/app/api/products/route.ts) | GET, POST, PATCH | S/M | Costs, tracking, units, balances and activity status | categories, subcategories, standard_material_sizes, products, inventory_balances |
| [quotations](../../apps/web/app/api/quotations/route.ts) | GET, POST, PATCH | S/M | Up to 200 quotes, job lookup, create, status and convert | quotations, products, create_workshop_quotation, convert_quotation_to_job |
| [reports](../../apps/web/app/api/reports/route.ts) | GET | M | Period summary plus separate credit total | get_workshop_reports, customer_advance_total |
| [standard-material-sizes](../../apps/web/app/api/standard-material-sizes/route.ts) | GET, POST, PATCH | S/M | Subcategory dimensions and specifications | subcategories, categories, standard_material_sizes |
| [suppliers](../../apps/web/app/api/suppliers/route.ts) | GET, POST, PATCH | S/M | Supplier directory and active status | suppliers |

- Server guards use the session cookie. See [session helper](../../apps/web/lib/auth/session.ts) and [payment dispatch](../../apps/web/lib/payments.ts). Some handlers use aliases for multiple methods.
- Audit view is read only and fetches 21 results for pages of 20. Category upload handlers share the category-images bucket. Verify clients before consolidation.
- No tool routes, standalone consolidated inventory ledger or general settings API were found. Stock history spans multiple registers.
