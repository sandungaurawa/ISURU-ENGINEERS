# Tool Management QA

Local web only. The original tool migration is installed on the shared database. QA Angle Grinder TL-D1031890 completed issue, damaged return, maintenance and repair. Five events and six audit entries including category creation were verified.

The [service migration](../../supabase/migrations/20261217000200_tool_service.sql) was verified on the shared database on 2026-12-17. TL-D1031890 showed a reminder for 2026-12-20. A sample attachment opened in history. The service completion cleared the date, restored Available and recorded LKR 0.00. Three new audit entries and eight total history events were verified. Nonzero costs were tested in isolation. Details displays the 60 × 40 mm QR label encoding the stable tool code. Physical printing and scanning remain unverified.

Enter a repair charge once per cost on return or status change. Tool reports sums these charges independently of Expenses. Damage photos belong to individual history events. Set the next service date on registration, edit, return or status change. Dashboard and reports show overdue and upcoming service within seven days using the Colombo date. Retired tools are excluded.

## Repeatable checks

The [tool code migration](../../supabase/migrations/20261217000300_tool_codes.sql) follows the service migration. It changes existing codes once, keeps old codes searchable and preserves past audit labels. Angle Grinder becomes TL-AG-001, followed by TL-AG-002 for another unit. Editing a tool does not reassign its code. Names without ASCII letters or digits use TL-GEN-001 and the same duplicate numbering.

Start the web dev server at http://localhost:3000. Install @electric-sql/pglite and playwright-core in a temporary folder and point NODE_PATH at its node_modules. With Chrome installed, run `node docs/qa/tools.cjs --ui` from the repository root. Omit --ui for SQL only.

The script creates an in-memory database with fixture users and an audit table. Chrome intercepts API calls and runs the tools route with a fixture session and a local database adapter. No real login, Supabase gateway, production policies or shared records are exercised.

## Shared database follow-up

Use approved records only. These steps save history.

1. As Admin create Power Tools under Tool categories.
2. As Manager register a drill. Check its TL code and Available status. No job, worker or stock item is required.
3. Issue it to a worksite with a holder and expected date. Check it disappears from the available list.
4. Return it with Damaged status and describe the fault. Check history and confirm it cannot be issued.
5. Under All tools open Details and change status to Under maintenance. After repair mark Available.
6. Verify category purchase costs, dashboard counts, admin audit entries and unchanged material balances. Check staff cannot open the module.
