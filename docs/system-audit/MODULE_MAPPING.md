# Module map • 17 December 2026

The single [Home page](../../apps/web/app/page.tsx) renders these 25 sections from [DashboardLayout](../../apps/web/app/components/DashboardLayout.tsx). Use `/?section=<id>` with an authorized session. A screen can have several API calls. The table gives the main contracts.

**Prior QA** marks a previously exercised path. **Implemented** means source exists with no full workflow verified here. **Partial** means a known gap or important untested part. No entry certifies the entire module.

| Section | Entry | Primary API after /api/ | Evidence | Scope |
|---|---|---|---|---|
| dashboard | [Home](../../apps/web/app/page.tsx) | dashboard | Prior QA | Open jobs and active customer and material counts |
| customers | [CustomersManagement](../../apps/web/app/components/CustomersManagement.tsx) | customers | Prior QA | Create and manage contacts |
| suppliers | [SuppliersManagement](../../apps/web/app/components/SuppliersManagement.tsx) | suppliers | Prior QA | Directory and receipt supplier linkage |
| quotations | [QuotationsManagement](../../apps/web/app/components/QuotationsManagement.tsx) | quotations | Prior QA | Draft, sent, approved, job conversion and print |
| jobs | [JobsManagement](../../apps/web/app/components/JobsManagement.tsx) | jobs, jobs/details, jobs/team | Partial | Lifecycle and costs verified previously. Team save needs QA |
| job-types | [JobTypesManagement](../../apps/web/app/components/JobTypesManagement.tsx) | job-types | Implemented | Type lookup used in jobs. Edit coverage unknown |
| categories | [CategoriesManagement](../../apps/web/app/components/CategoriesManagement.tsx) | categories, categories/upload-image | Implemented | Category hierarchy and storage. Overlapping image route |
| standard-material-sizes | [StandardMaterialSizesManagement](../../apps/web/app/components/StandardMaterialSizesManagement.tsx) | standard-material-sizes | Implemented | Dimensions, codes and length. QA used an existing size |
| products | [ProductsManagement](../../apps/web/app/components/ProductsManagement.tsx) | products | Partial | INDIVIDUAL and BULK. Pack configuration blocked on shared schema |
| material-receipts | [MaterialReceiptsManagement](../../apps/web/app/components/MaterialReceiptsManagement.tsx) | material-receipts | Partial | Individual receipt confirmed earlier. Pack receipt unavailable |
| inventory | [InventoryManagement](../../apps/web/app/components/InventoryManagement.tsx) | inventory, inventory/items | Partial | Balances and piece inspection. No unified movement history |
| material-reservations | [MaterialReservationsManagement](../../apps/web/app/components/MaterialReservationsManagement.tsx) | material-reservations | Prior QA | Reserve and release. Prior issue closed reservation |
| material-issue | [MaterialIssuesManagement](../../apps/web/app/components/MaterialIssuesManagement.tsx) | material-issues | Prior QA | Issue to job. Job selector has a page limit |
| material-cutting | [MaterialCuttingManagement](../../apps/web/app/components/MaterialCuttingManagement.tsx) | material-cuts | Prior QA | Individual cuts and reusable remainder. Imperial posting needs QA |
| material-usage | [MaterialUsageManagement](../../apps/web/app/components/MaterialUsageManagement.tsx) | material-usage | Prior QA | Record cost and consumption by issue line |
| material-returns | [MaterialReturnsManagement](../../apps/web/app/components/MaterialReturnsManagement.tsx) | material-returns | Prior QA | Unconsumed items return to stock |
| scrap | [ScrapManagement](../../apps/web/app/components/ScrapManagement.tsx) | material-scrap, material-scrap/sales | Partial | Weight recorded. Sale failed previously and awaits verification |
| labour | [LabourManagement](../../apps/web/app/components/LabourManagement.tsx) | labour | Partial | Attendance and worker advance verified earlier. Full payroll still pending |
| expenses | [ExpensesManagement](../../apps/web/app/components/ExpensesManagement.tsx) | expenses | Prior QA | Job expense and cash settlement verified earlier |
| invoices | [InvoicesManagement](../../apps/web/app/components/InvoicesManagement.tsx) | invoices, customer-advances | Partial | Payment flow verified. Pre-invoice credit reconciliation pending |
| bank-accounts | [BankAccounts](../../apps/web/app/components/BankAccounts.tsx) | bank-accounts | Partial | Masked selection and transfer recorded. Admin changes and printing need checks |
| reports | [ReportsManagement](../../apps/web/app/components/ReportsManagement.tsx) | reports | Partial | Period totals. Material Usage excludes cuts and scrap |
| users | [AdminUserManagement](../../apps/web/app/components/AdminUserManagement.tsx) | admin/users, admin/users/create | Partial | AdminUserDirectory handles account actions. Audit gaps remain |
| audit-log | [AdminAuditLog](../../apps/web/app/components/AdminAuditLog.tsx) | admin/users?view=audit | Partial | Stored audit events. Some important actions missing |
| settings | [SettingsManagement](../../apps/web/app/components/SettingsManagement.tsx) | auth/change-password, auth/preferences | Implemented | Password change. Language preference in shared shell |

## Components outside the main navigation

- Home handles registration, login and required password change. AdminUserDirectory lists approved and inactive accounts. AdminAuditLog has its own navigation item.
- JobDetails and JobTeam sit under Jobs. CustomerAdvances is accessible in job and invoice workflows. BankAccounts also provides shared payment controls. PrintLetterhead and the SVG asset are shared by commercial documents. LengthInput uses lib/length.ts for feet and inches. lib/purchase.ts validates bulk conversions.
- Android has native dashboard, jobs, inventory, customers and suppliers plus selected web modules in More. Check the module IDs in MainActivity.kt against DashboardLayout when adding a screen. No Android execution in Phase 1.
- Missing across clients and storage visibility — tool dashboard, registry, categories, registration, issue, return, history and reports. Tools should be a sibling of Materials with independent tables, handlers, screens, rules and reporting.
