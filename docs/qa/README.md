# Gate order regression test

A manager prepares a two-panel gate quotation for an existing customer. Each panel costs LKR 50,000. Labour adds LKR 25,000 and the customer gets a LKR 5,000 discount.

1. Save the quote, mark it sent, approve it and create a job. Check the displayed code, customer and planned estimate of LKR 120,000. Repeat conversion to check that only one job exists.
2. Find the job on the second page of the invoice picker. Enter the agreed lines and discount manually. Void the first draft. Both draft and void leave billed and outstanding amounts at zero.
3. Create a replacement and issue it. Both amounts should be LKR 120,000. Reject an overpayment of LKR 120,001 in the form and database.
4. Collect LKR 50,000 and verify PARTIAL with LKR 70,000 due. Collect the balance and verify PAID, zero due and two payment records.

## Run locally

Start the web app on localhost port 3000. With Chrome installed, run from the repository root in PowerShell.

```powershell
npm.cmd install --prefix "$env:TEMP/isuru-db-check" --ignore-scripts --no-audit --no-fund playwright-core@1.66.0 @electric-sql/pglite@0.6.3
$env:NODE_PATH="$env:TEMP/isuru-db-check/node_modules"
node docs/qa/gate-order.cjs
node docs/qa/gate-order.cjs --advance
```

The advance variant records LKR 50,000 in cash, retries the same request, prints a receipt to PDF and adds a LKR 20,000 transfer through SQL. It checks that the draft and void do not consume the credit, issuing leaves LKR 50,000 due, and the final payment settles the invoice.

Playwright intercepts browser API requests. PGlite runs the jobs, quotations, invoices and customer advances migrations in memory with minimal customer, user, bank, job type and product tables. The test simulates authentication, quotation status updates, joins and job paging. It does not cover Next.js API handlers, Supabase permissions, production records, physical fabrication, inventory or a physical printer.

## Workshop audit checks

Use the same temporary dependencies and NODE_PATH above. Run `node docs/qa/workshop-audit.cjs` for PostgreSQL checks and `node docs/qa/audit-ui.cjs` with localhost running for browser checks.

The database test applies the jobs and both audit migrations to an isolated database. It exercises session creation, personal and admin password changes, account deletion, material creation, editing, deactivation, reactivation and deletion, job creation, adjustments and stock quantities. It checks field changes, actor names, preservation of existing entries, omission of secrets and rollback on audit failure. It also checks access under anon, authenticated and service_role.

The browser test calls the local audit endpoint without authentication, then simulates signed-in roles to check the menu, direct section access, paging, filtering and before/after fields. It does not mutate the shared database. After applying the migration, verify material actor attribution through the deployed API because the isolated test supplies the PostgREST request headers directly.
