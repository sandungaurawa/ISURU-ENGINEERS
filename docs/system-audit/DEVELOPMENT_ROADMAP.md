# Recommended sequence • 17 December 2026

Phase 1 remains the original inspection baseline. Phase 2 changes stay local until a combined release is authorized.

## P0 — Expense access implemented locally

**Expense policy.** Admin and manager can read and manage expenses. The default for staff and cashier is no summary or register. See [local test results and remaining checks](../qa/expense-access.md). No schema change. Pending real-session and Android device verification before release.

Acceptance criteria for this one change

1. Document anonymous, temporary password, staff, cashier, manager and admin expectations. Restrict the server response first. Align navigation and direct links for both clients.
2. Verify the permitted response still includes the correct expense and payment totals. Verify denied roles receive no sensitive records. Confirm login, logout and dashboard remain usable.
3. Record the checks, changed files and rollback instructions. Test locally before any approved production release.

## P0 — Next separate reviews

- Apply the agreed role matrix one route family at a time to invoices, quotations, products and directories. Review Android cache, WebView cookies, self-service password change revocation, final-admin protection and login throttling.
- Obtain an owner-approved read-only schema and permission inventory. Reconcile the 15 baseline definitions, RLS, storage and function grants. Compare the deployed schema to the migration chain and record a reproducible baseline. Keep existing rows intact.
- Establish how to identify QA in financial and stock reports. Do not delete history or reverse money automatically.

## P1 — Workshop operations

1. Resolve the package configuration mismatch after migration review and approval. Verify both direct and converted receipts, per-piece job cost, stale forms and rollback. Use the acceptance examples in [Business workflows](BUSINESS_WORKFLOWS.md).
2. Confirm the scrap function version, verify a sale and reconcile revenue. Next test advance receipts through issue and settlement. Keep customer credit and payroll credit distinct.
3. Address job selection beyond 50, test imperial cutting end to end, verify multiple team members and independently validate payroll with a period approved by the owner.
4. Plan the independent Tools module. Inspect the schema again before DDL. Keep separate tool_categories, tools and tool_transactions or equivalent, with independent API handlers, UI, business logic and reports. Reuse authentication and role checks. No mandatory dependency on jobs, workers, materials or projects.

### Tool acceptance plan

Local web and shared database QA completed for the original workflow and service migration. Physical QR printing and scanning remain pending. See [Tool QA](../qa/tool-management.md).

- First slice — category, register and list one physical asset per unique generated code. Name, category, image and description belong in the basic form. Brand, model, serial, date, price, condition and location remain optional.
- Second slice — atomic issue and return with immutable movement history. Record signed-in actor, optional holder, issue date, initial condition, optional expected return, actual return, final condition and notes. Reject simultaneous duplicate issues and repeated returns. Verify movements without creating a job or worker.
- Third slice — dashboard, search, history, tool-only reports and admin audit events. Cover AVAILABLE, ISSUED, AT_WORKSITE, UNDER_MAINTENANCE, DAMAGED, LOST and RETIRED. Verify no material balance changes. Define staff visibility before release.

## P2 and P3

P2 covers audit event completeness, unified material history, comparable cost definitions, staff navigation, pagination and duplication cleanup. P3 defers QR scanning, advanced analytics, maintenance scheduling and expanded offline synchronization. Preserve the existing Android client.

## Checks for a later implementation phase

Run these local checks from the repository root in PowerShell with installed web dependencies.

```powershell
Set-Location apps/web
npx.cmd --no-install tsc --noEmit --incremental false
npx.cmd --no-install eslint app lib --no-cache
```

A later release also needs a production build, browser checks at desktop and mobile widths, Android compatibility review where applicable, database before/after evidence and audit review. Record any untested paths explicitly. The [earlier QA notes](../qa/README.md) include isolated tests and do not prove shared database behavior.
