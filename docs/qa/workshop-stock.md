# Workshop stock · localhost QA

The 19 December 2026 changes are local. The shared schema check found the receipt, issue, cutting, scrap and usage functions, but no purchase units or workshop stock migration. Apply the [purchase units](../../supabase/migrations/20261216000200_purchase_units.sql) migration once before [workshop stock](../../supabase/migrations/20261219000100_workshop_stock.sql). Refresh localhost after both succeed.

## Daily workflow

1. Material Catalogue keeps category, size and product setup together. Choose the cross-section, thickness and grade before planning cuts. One plan handles a single material and job.
2. Add Stock accepts new purchases, unrecorded opening balances and existing cut pieces. For existing pieces, record the actual length and value per piece. Give each length a separate line. A rack is optional. Receive separately for different racks. For bulk supplies the latest specified rack is a material-level hint.
3. My Stock expands a material into lengths. Expand a group for the individual codes and receipt source where recorded. Blank supplier details remain unknown.
4. Use Materials takes fresh stock. Select an open job and required pieces. Select each actual source and enter the lengths and counts cut from that piece. The remainder is the original length minus the recorded lengths. Confirm only after comparing the proposal with physical stock. A remainder returns automatically unless marked as weighed scrap. Do not manually return it again.
5. For prior issues and reservations, expand Reservations & previously issued materials. Review receipts, issues, cutting, usage, returns and scrap under History & Reports. Issues are movements and must not be added again to consumed costs. Cutting entries use only the recorded lengths. Scrap weight is measured, with zero initial scrap cost in the quick path.

## Repeatable checks

With localhost running, NODE_PATH pointing to the temporary installation of @electric-sql/pglite and playwright-core, and Chrome installed, run from the repository root

- `node docs/qa/workshop-stock.cjs` tests SQL routines and request replay.
- `node docs/qa/workshop-stock.cjs --ui` exercises the real localhost UI and the use route through a test session, fixture API reads and in-memory SQL. No shared stock writes.
- `node docs/qa/sidebar-scroll.cjs` checks desktop and mobile navigation.

A gate needs two pieces each of 7, 5 and 3 ft. Starting stock is ten 20 ft bars, two 8 ft offcuts, one 5 ft 6 in offcut and three 3 ft offcuts. Manually select one original and five existing pieces. After cutting, 200 ft 6 in remains in stock including 17 ft 6 in of new offcuts. Verify an oversized cut rolls back, an unassigned rack stays empty, a source supplier survives cutting and 400 rods less 35 leaves 365.

The shared Supabase session and real workshop posting remain untested for these changes.
