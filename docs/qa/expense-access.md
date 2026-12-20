# Local expense access • 17 December 2026

| Session | GET and POST policy | Direct web link | Android More |
|---|---|---|---|
| Anonymous | 401 | Login | Sign in |
| Temporary password | 401 | Password change | Password change |
| Staff or cashier | 403 | Dashboard | Hidden |
| Manager or admin | Allowed with existing validation | Expense register | Visible |

The restriction applies before supplier and job lookups. No expense summary is exposed to denied roles. The shared dashboard contains counts only. No bank, payroll, invoice or database permission changes in this task.

## Files

- apps/web/lib/expenseAccess.ts and apps/web/app/api/expenses/route.ts share the server policy and prevent caching of successful lists.
- apps/web/app/page.tsx, app/components/DashboardLayout.tsx and app/components/ExpensesManagement.tsx gate direct navigation, menu, pins, search, fetch and rendering.
- apps/android/app/src/main/java/lk/isuruengineers/workshop/ui/MainActivity.kt filters the More list, selection and restored module.
- docs/qa/expense-access.cjs, docs/system-audit/API_MAPPING.md and docs/system-audit/DEVELOPMENT_ROADMAP.md record tests and policy.

## Results

Real localhost anonymous GET and POST both returned 401. The regression harness exercised actual TypeScript handler and session code with test adapters and ran Chrome against the local UI with intercepted API responses. Six states at 1366 and 390 pixels passed. Allowed GET preserved 500 total, 200 paid and 300 outstanding. Empty authorized POST returned validation error 400. Restricted requests read no expense rows. Desktop logout UI returned to login under the test fixture.

TypeScript, ESLint, local Next production build and Android compileDebugKotlin passed. No production release. The Android build used the Kotlin compiler's JVM 24 fallback for JDK 25.

With localhost running and Chrome installed, from repository root in PowerShell

```powershell
npm.cmd install --prefix "$env:TEMP/isuru-db-check" --ignore-scripts --no-audit --no-fund playwright-core@1.66.0
$env:NODE_PATH="$env:TEMP/isuru-db-check/node_modules"
node docs/qa/expense-access.cjs
```

Before release, use real role sessions on localhost to check login, dashboard, /?section=expenses, register totals against the source records and logout. Verify Android More and account switching on a device configured for localhost. Do not create live expenses for this check. No authenticated shared-database or device test is claimed.

Rollback by reverting only the expense-access changes listed above from the reviewed release diff. Keep the server restriction if rolling back just the UI. No database rollback is needed.
