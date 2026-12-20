# ISURU ENGINEERS • Phase 1 system audit

17 December 2026 · Working tree based on e241a9c · Documentation only

The workshop already has a functioning order, job, stock and billing foundation. Retain it. The first recommended development task is to agree and enforce who can read expenses. Tool management is the largest missing operational module.

## Architecture

```text
Owner, manager and staff
  ├─ Web · Next.js App Router, React, TypeScript, Tailwind
  │   Home → DashboardLayout → section components
  └─ Android · Kotlin and Jetpack Compose
      Retrofit, Room, WorkManager and selected WebView screens
                    ↓
            Next.js /api handlers
            cookie → session → approved account → role
                    ↓
           server-only Supabase client
             ├─ PostgreSQL tables, transactional RPCs and audit triggers
             └─ category-images storage

Planned sibling modules
  Materials and Inventory  |  Tools (absent, independent)
```

The web project declares Next.js 16.5.1, React 19.3.1 and Tailwind 4.3.3. [Home](../../apps/web/app/page.tsx) controls login and section selection. [Navigation](../../apps/web/app/components/DashboardLayout.tsx) contains 25 destinations. [Language support](../../apps/web/app/i18n/language.tsx) includes Sinhala and English, with some hard-coded English labels remaining. Vercel configuration selects sin1. No live deployment was performed.

[Android](../../apps/android/README.md) is already partially implemented. Inspect WorkshopApi.kt, WorkshopRepository.kt, WorkshopDatabase.kt, JobsSyncWorker.kt, PersistentSessionCookieJar.kt and MainActivity.kt under apps/android/app/src/main/java/lk/isuruengineers/workshop. Native screens use the web API. More opens selected web sections. Room caches records and WorkManager schedules refresh. The default target is production. Treat writes as real unless the target has been verified. packages/shared contains only a placeholder. docs/qa holds earlier evidence and test utilities. supabase/migrations holds database changes.

## Authentication and trust

The [session helper](../../apps/web/lib/auth/session.ts) creates a random 32-byte token and stores its SHA-256 digest. The isuru_session cookie lasts seven days, is HttpOnly, SameSite Lax and Secure in production. Ordinary access checks expiry, revocation, approved status and temporary-password state. Login compares bcrypt hashes. Registration creates pending staff. Admin creation sets a temporary password. The [server client](../../apps/web/lib/supabase/admin.ts) uses privileged credentials. The separate browser client uses a publishable key. API checks must govern access even when the UI hides controls.

## Findings by status

| Status | Scope |
|---|---|
| Previously demonstrated | Login and admin actions, quotation to job, individual stock movement, cut and reusable remainder, usage, return, attendance, expense payment and invoice settlement |
| Partially verified | Bank configuration, customer advances, team management, payroll, imperial inputs, reports, central auditing and Android |
| Blocked | Package conversions require missing shared database fields and RPC |
| Previously failed | Scrap sale failed in earlier QA. Repair exists in source. Current execution unverified |
| Missing | Independent tool management, consolidated inventory history and a complete reproducible database baseline |
| Security review | Broad staff reads, cashier policy, native session handoff, revocation and actual database grants |

## Evidence and boundaries

- Reviewed working files, including uncommitted changes. The initial git status listed 63 entries. This is not a certification of deployed source parity.
- Counted 37 API route files and 23 SQL migrations. Read-only configured Supabase metadata listed 48 relations and 31 RPC paths. Live policies and function bodies were not available in this metadata.
- Read-only QA record checks corroborated the paid invoice, job and piece statuses and unsold scrap in [Business workflows](BUSINESS_WORKFLOWS.md). A sample of up to 100 audit rows contained login, reset_password, change_password, delete_account, material_created, material_updated, material_deactivated, material_reactivated, stock_movement, stock_adjustment and job_created. This shows actual persistence, not exhaustive coverage.
- TypeScript no-emit with incremental writes disabled and ESLint app/lib without caching both exited 0. No production build, Android build, migration, browser role exercise, new stock posting or write-based QA was run. Existing QA and current observations have separate labels.

## Documents

1. [Module mapping](MODULE_MAPPING.md)
2. [Database mapping](DATABASE_MAPPING.md)
3. [API mapping](API_MAPPING.md)
4. [Business workflows](BUSINESS_WORKFLOWS.md)
5. [Missing features and risks](MISSING_FEATURES.md)
6. [Development roadmap](DEVELOPMENT_ROADMAP.md)
