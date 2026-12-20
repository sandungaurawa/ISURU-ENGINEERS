# Database mapping • 17 December 2026

Read-only OpenAPI metadata from the configured Supabase project returned **48 relations and 31 RPC paths**. The key stayed in the local process. A listed signature does not establish its deployed SQL body, grants, trigger state, performance or the Vercel environment's project identity. No database mutation, migration or new login ran.

## Baseline and reproducibility

These 15 objects were present but have no corresponding CREATE TABLE in the 23 repository migrations.

- inventory_balances
- customers
- products
- stock_movements
- standard_material_sizes
- profiles
- app_users
- app_sessions
- suppliers
- inventory_transaction_items
- categories
- inventory_items
- subcategories
- inventory_transactions
- material_scrap

The first migration already alters inventory_transactions. The chain needs an earlier baseline to reproduce an empty installation. The web app authenticates with app_users. The purpose of profiles needs confirmation. Preserve all 15 objects. Reconcile a schema-only export against version control before planning upgrades.

## Migration index

All 33 tables created by these files appeared in the metadata. Each has an ENABLE ROW LEVEL SECURITY statement in source. Effective live policies, grants, private schemas and storage permissions require an owner-level catalogue review. Some functions below are internal triggers and should not appear as HTTP RPCs.

| SQL source | New tables | Functions defined or replaced |
|---|---|---|
| [20261212210500_material_receipts](../../supabase/migrations/20261212210500_material_receipts.sql) | Uses existing tables | post_material_receipt |
| [20261213001000_material_receipt_corrections](../../supabase/migrations/20261213001000_material_receipt_corrections.sql) | inventory_receipt_corrections | correct_individual_material_receipt |
| [20261213002000_job_types](../../supabase/migrations/20261213002000_job_types.sql) | job_types | Schema change |
| [20261213003000_workshop_jobs](../../supabase/migrations/20261213003000_workshop_jobs.sql) | jobs | Schema change |
| [20261213004000_material_issues](../../supabase/migrations/20261213004000_material_issues.sql) | Uses existing tables | post_material_issue |
| [20261213005000_material_returns](../../supabase/migrations/20261213005000_material_returns.sql) | Uses existing tables | post_material_return |
| [20261213006000_material_cutting](../../supabase/migrations/20261213006000_material_cutting.sql) | inventory_cut_batches, inventory_cut_details | post_material_cut |
| [20261213007000_material_usage](../../supabase/migrations/20261213007000_material_usage.sql) | material_usage_records, material_usage_items | enforce_material_return_against_usage, post_material_usage |
| [20261213008000_scrap_management](../../supabase/migrations/20261213008000_scrap_management.sql) | material_scrap_sales | record_material_scrap, sell_material_scrap |
| [20261213009000_inventory_reservations](../../supabase/migrations/20261213009000_inventory_reservations.sql) | inventory_reservations, inventory_reservation_items, inventory_reservation_events | reserve_inventory_for_job, release_inventory_reservation, enforce_inventory_issue_reservations, prevent_reserved_inventory_item_state_change |
| [20261213010000_user_language_preference](../../supabase/migrations/20261213010000_user_language_preference.sql) | Uses existing tables | Schema change |
| [20261213011000_workshop_quotations](../../supabase/migrations/20261213011000_workshop_quotations.sql) | quotations, quotation_items | create_workshop_quotation, convert_quotation_to_job |
| [20261213012000_workshop_expenses](../../supabase/migrations/20261213012000_workshop_expenses.sql) | expenses, expense_payments, expense_events | create_workshop_expense, record_workshop_expense_payment |
| [20261213013000_workshop_invoices](../../supabase/migrations/20261213013000_workshop_invoices.sql) | invoices, invoice_items, invoice_payments, invoice_events | create_workshop_invoice, issue_workshop_invoice, record_workshop_invoice_payment, void_workshop_invoice |
| [20261213014000_workshop_labour_payroll](../../supabase/migrations/20261213014000_workshop_labour_payroll.sql) | workshop_workers, worker_events, worker_attendance, worker_attendance_events, worker_advances, payroll_runs, payroll_lines, payroll_advance_allocations, payroll_payments | create_workshop_worker, update_workshop_worker, record_workshop_worker_attendance, record_workshop_worker_advance, create_workshop_payroll_run, record_workshop_payroll_payment |
| [20261213015000_workshop_reports](../../supabase/migrations/20261213015000_workshop_reports.sql) | Uses existing tables | get_workshop_reports |
| [20261215000100_admin_account_audit](../../supabase/migrations/20261215000100_admin_account_audit.sql) | admin_account_audit | admin_account_action |
| [20261215000200_workshop_bank_accounts](../../supabase/migrations/20261215000200_workshop_bank_accounts.sql) | workshop_bank_accounts | check_workshop_payment_method, record_workshop_bank_transfer |
| [20261215000300_customer_advances](../../supabase/migrations/20261215000300_customer_advances.sql) | customer_advances | record_customer_advance, issue_workshop_invoice, protect_job_credit, customer_advance_total |
| [20261215000400_workshop_audit_log](../../supabase/migrations/20261215000400_workshop_audit_log.sql) | Uses existing tables | audit_workshop_event |
| [20261215000500_fix_scrap_sale](../../supabase/migrations/20261215000500_fix_scrap_sale.sql) | Uses existing tables | sell_material_scrap |
| [20261216000100_job_team](../../supabase/migrations/20261216000100_job_team.sql) | job_team_members | Schema change |
| [20261216000200_purchase_units](../../supabase/migrations/20261216000200_purchase_units.sql) | Uses existing tables | check_pack_pieces, post_pack_receipt |

## Data relationships

- app_users → app_sessions by user_id. Account actions and selected database triggers append admin_account_audit. Worker records are separate identities. job_team_members links a job to a worker or user, with a duty and assigning actor.
- customers → quotations → quotation_items. Conversion links quotations.job_id to jobs. jobs also reference job_types. invoices link jobs and customers with invoice_items, invoice_payments and invoice_events. customer_advances holds receipt amounts and applied credit. Bank details live in workshop_bank_accounts.
- categories → subcategories → standard_material_sizes → products. A product carries tracking_method and stock unit. inventory_balances gives aggregate quantity. stock_movements records changes. inventory_transactions and inventory_transaction_items record business documents and lines. Suppliers can be attached to receipts. inventory_receipt_corrections preserves reversal and replacement references.
- inventory_items gives individual codes, states and parent linkage. inventory_cut_batches links a job, source and optional offcut. inventory_cut_details holds allocated cut costs. material_usage_records and material_usage_items reference the issue. inventory_reservations has items and events. material_scrap and material_scrap_sales track kg separately.
- workshop_workers → worker_attendance and worker_advances. Worker and attendance events preserve domain changes. payroll_runs → payroll_lines → payroll_payments. payroll_advance_allocations applies worker credit. expenses can reference supplier and job and have expense_payments and expense_events.
- No tool category, asset, custody or tool history relation was visible. No proposed tool relation should require an inventory, job or worker key.

## Configured API observations

- Confirmed customer_advances, record_customer_advance, customer_advance_total, job_team_members, admin_account_audit and workshop_bank_accounts. This updates the December 15 missing-advance observation. Functional verification is still pending.
- **Mismatch** · products lacks purchase_unit, units_per_purchase and purchase_price. post_pack_receipt is absent. The last migration is present locally only as far as this inspection can establish.
- sell_material_scrap exists. The old and repaired definitions share a signature. The QA lot still has 5 kg available and zero sold. Verify the function body before inferring whether the fix ran.
- RPC names returned by metadata, including legacy helpers, follow. Visibility here is for the server credential only.

`admin_account_action`, `convert_quotation_to_job`, `correct_individual_material_receipt`, `create_workshop_expense`, `create_workshop_invoice`, `create_workshop_payroll_run`, `create_workshop_quotation`, `create_workshop_worker`, `customer_advance_total`, `get_workshop_reports`, `is_admin`, `issue_workshop_invoice`, `post_material_cut`, `post_material_issue`, `post_material_receipt`, `post_material_return`, `post_material_usage`, `record_customer_advance`, `record_material_scrap`, `record_workshop_bank_transfer`, `record_workshop_expense_payment`, `record_workshop_invoice_payment`, `record_workshop_payroll_payment`, `record_workshop_worker_advance`, `record_workshop_worker_attendance`, `release_inventory_reservation`, `reserve_inventory_for_job`, `rls_auto_enable`, `sell_material_scrap`, `update_workshop_worker`, `void_workshop_invoice`
