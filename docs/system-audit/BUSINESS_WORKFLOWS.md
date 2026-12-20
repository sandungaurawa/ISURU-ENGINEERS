# Workshop workflows • 17 December 2026

## Order to payment

Customer → quotation and lines → mark sent → approve → convert to job → assign team → issue materials → record time and expenses → draft invoice → issue → collect payments → reconcile. Job completion and invoice settlement are separate state changes. Team membership does not grant access or pay wages. An owner can design fabrication without becoming a paid worker.

A customer advance represents money received before invoice issue. The advance RPC and credit application are visible in the schema. Verify partial credit, duplicate request handling, overpayment and void behavior before relying on it. Avoid adding a credit to collections twice. A worker advance is distinct and is allocated by payroll.

**Evidence** · [December 15 QA](../qa/2026-12-15-workshop.md) recorded 10,000 cash plus 20,000 by bank after issue. Read-only recheck found INV-20261215-000002 paid 30,000 of 30,000. This does not exercise pre-invoice credit.

## Individual material

Category → subcategory → standard size → material definition → receipt → inventory. Reserve to earmark stock. Issue transfers pieces to a job. Cutting, usage and return are alternative outcomes for issued stock. A reusable remainder is automatically recorded by the cut RPC. Do not post a manual return for the same offcut. A full unused bar can be returned. Scrap is weighed separately and has its own sale history.

**Read-only recheck** · JOB-20261216-21DED629 remains IN_PROGRESS. QA-FLOW-1612 has two consumed original rows, one available 6,000 mm original and one available 2,000 mm offcut. The two available pieces sum to 8,000 mm. The earlier [walkthrough](../qa/materials-walkthrough.cjs) explains each checkpoint. Running it is optional and was outside inspection.

**Pending acceptance case** · Receive one 20 ft bar, reserve and issue it, then cut 7 ft and 5 ft. Expect one linked 8 ft offcut, no unaccounted source quantity and no scrap unless explicitly recorded. Verify after refresh in inventory, job cost and movement records. The earlier metric example does not prove this exact posting.

## Bulk material

Direct quantities use the stock unit. Optional purchase conversions are in the working tree. A packet of 100 rods at LKR 3,000 would cost LKR 30 per rod. Four packets should increase stock by 400. Issue 40, use 35 and return 5. Expect 365 remaining, zero issue balance and LKR 1,050 used. Test a direct purchase of discs too. Validate stale pack rejection, fractional pieces, rollback, price changes and duplicate submission. The current pack design updates cost for future issues to the most recent purchase unit cost. It does not implement weighted averaging. This is an expected scenario, not a shared-database result.

## Job margin and payroll

Job Details uses issued, partial and paid invoice totals less material usage, cut line costs, attendance earnings and linked expenses. Outstanding invoices can contribute to estimated profit before collection. Avoid recording the same wage or material twice as an expense. The period report uses usage records for consumption, so its material total can differ. Monthly payroll combines attendance and worker credit. The attendance constraint allows one row per worker per day and a single optional job per row. Multiple workers per job are supported. Same-day cost splitting remains a gap.

## Proposed tool workflow

Create a tool category → register one asset with a unique code → issue with date and initial condition → optionally record a holder and expected return → return with actual date, condition and notes → inspect permanent movement history. No job, worker or stock record should be needed. No implementation or test yet.
