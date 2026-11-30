# Master Defect Register (`DEF-001`–`DEF-026`)

*Consolidates all `22` verified defects from `Pluck-Agro-ERP @ 68302a6` (`docs/project-review/defect-register.csv`) PLUS `4` new cross-phase/documentation defects (`DEF-023`–`DEF-026`) uncovered during Stage A independent audit.*

## Severity Breakdown
- **P0 — Critical:** **3** (`DEF-001`, `DEF-002`, `DEF-003`)
- **P1 — High:** **8** (`DEF-004`–`DEF-010`, `DEF-023`)
- **P2 — Medium:** **10** (`DEF-011`–`DEF-018`, `DEF-024`, `DEF-025`)
- **P3 — Low:** **4** (`DEF-019`–`DEF-021`, `DEF-026`)
- **P4 — Info/Maintainability:** **1** (`DEF-022`)
- **Total Open Defects:** **26** (`0` Closed)

| Defect ID | Priority | Source / Phase | Title | Independent Evidence (`2026-11-29`) | Target Remediation Phase |
|---|---|---|---|---|---|
| `DEF-001` | **P0** | Security / Live | Public Git repos & credential exposure (`pluck_erp` SQL dump + `Pluck-Agro-ERP/docs/live-users-and-vercel.md`) | Verified BOTH repos still publicly cloneable on `2026-11-29`; `live-users-and-vercel.md` (`7,293 B`) tracked in Git | Immediate (`Q-01`) |
| `DEF-002` | **P0** | Infra / Deploy | Live site HTTP 503 (paused DB) & Phase 5 code/migration drift (`0074`–`0083`) | Prior health check HTTP 503; `68302a6` pushed ahead of DB migrations | Phase 02 / 15 (`AD-02`) |
| `DEF-003` | **P0** | Phase 03 / RLS | `sessions_valid_after` revoked JWTs bypass PostgreSQL RLS | Verified `0` of `83` migrations inspect `auth.jwt()` (`0029` only adds column) | Phase 03 |
| `DEF-004` | **P1** | Phase 03 / RLS | Terminated/suspended employees still pass PostgreSQL RLS checks | Verified `employment_status` absent from RLS active-user helper across all `83` migrations | Phase 03 |
| `DEF-005` | **P1** | Phase 03 / Auth | Insecure Supabase Auth config on dev projects (public signup / weak password policy / no HIBP) | Verified in Project Review Supabase auth audit | Phase 03 |
| `DEF-006` | **P1** | Phase 04 / Arch | Legacy Management Portal (`/management/**`) vs Operations Portal (`/operations/**`) separation absent | Verified `0` `/management` routes and `0` `/operations` routes across all `135` pages in `Pluck-Agro-ERP` | Phase 04 (`AD-01`) |
| `DEF-007` | **P1** | Phase 02–10 / Domain | Core Pluck Agro 9-grade cleaning, Stone Gum yield, IAS 2 valuation, Export PO, Dispatch, Banking & Finance missing (`158/239` = 66.1%) | Verified `11` stub pages (`~1.0 KB` each) & `0` Pluck Agro valuation/9-grade tables | Phases 02, 06–11 |
| `DEF-008` | **P1** | Phase 14 / QA | Zero authenticated Playwright E2E tests & missing Phase 4/5 RLS database tests | Verified `6` Playwright specs test unauthenticated redirects only | Phase 03 / 14 |
| `DEF-009` | **P1** | Phase 02 / Storage | Zero Supabase Storage buckets or file upload/download support | Verified `0` migrations mention `storage.buckets` | Phase 02 / 11 |
| `DEF-010` | **P1** | Phase 03 / RBAC | 5 of 7 RBAC permission scopes unenforced in RLS | Verified in Project Review RLS audit | Phase 03 |
| `DEF-023` | **P1** | Stage A / Governance | **NEW:** Workspace vs. Repo split + dual-track Phase numbering collision (`Pluck-Agro-ERP` Phases 0–5 vs. Charter Phases 00–15) | Verified `/home/user` has no Git repo; `Pluck-Agro-ERP` built divergent clean-room roadmap | Stage C (`AD-01`) |
| `DEF-011` | **P2** | Phase 03 / Security | Missing CSP and HSTS security headers | Project Review Security audit | Phase 03 |
| `DEF-012` | **P2** | Phase 03 / Security | In-memory serverless-unsafe login rate limiter & spoofable `X-Forwarded-For` | `lib/security/rate-limit.ts` | Phase 03 |
| `DEF-013` | **P2** | Phase 05 / 12 | Zero approval limits, zero master data, zero super admin, zero legacy data migrated on live DB | Project Review DB audit | Phase 05 / 12 |
| `DEF-014` | **P2** | Phase 04 / UI | Active `notifications` table disconnected from global header & `/notifications` is a `1,056 B` stub | Verified `app/(dashboard)/notifications/page.tsx` (`1,056 B`) | Phase 04 |
| `DEF-015` | **P2** | Phase 04 / UI | Dashboard shows `"Planned"` badge on DB outage & stale `"Not built yet"` for approvals | Project Review UI/UX audit | Phase 04 |
| `DEF-016` | **P2** | Phase 04 / UI | Dark mode unimplemented, `lucide-react` used instead of approved `react-icons`, disabled header search | Verified `package.json`: `react-icons = False`, `lucide-react = True` | Phase 04 |
| `DEF-017` | **P2** | Docs | Severe drift in `Pluck-Agro-ERP` `README.md`, `package.json`, `live-users-and-vercel.md` | Project Review & Stage A doc audit | Stage C / Phase 15 |
| `DEF-018` | **P2** | Phase 03 / AuthZ | Phase 0/1 read services lack internal `requirePermission()` guards | Project Review Security audit | Phase 03 |
| `DEF-024` | **P2** | Phase 01 Docs | **NEW:** `docs/phase-01/01-functional-requirements/requirements-traceability.csv` used non-standard disposition labels instead of Section 3.1 5-value taxonomy | Verified directly in CSV; normalized in `docs/remediation/02-traceability/FEATURE-IMPLEMENTATION-REGISTER.csv` | Stage C |
| `DEF-025` | **P2** | Phase 01 Docs | **NEW:** `docs/phase-01/10-decisions/unresolved-decisions.md` bundled `DISC-06`–`DISC-09` as a range instead of itemized entries | Verified only `6` explicit `DISC-XX` tokens in `unresolved-decisions.md`; remediated in `01-decisions/BUSINESS-RULE-RECONCILIATION.md` | Stage C |
| `DEF-019` | **P3** | Quality | ESLint React Compiler warning on `DataTable` | Project Review QA report | Phase 04 |
| `DEF-020` | **P3** | Quality | Deprecated `eslint@9.39.5` & placeholder support email | Project Review QA report | Phase 04 |
| `DEF-021` | **P3** | Phase 11 | Zero printable PDF generation (`0 / 55` legacy docs) & no scheduled quality retest job | Verified `app/**/route.ts` has `0` PDF endpoints | Phase 11 |
| `DEF-026` | **P3** | Phase 01 Docs | **NEW:** `docs/phase-01/06-application-design/route-inventory.md` describes `12` `RETIRED_TEMPLATE` files as "12 obsolete HTML files" (actual: `11` HTML + `1` PHP stub `PG-238`) | Verified directly in `route-inventory.csv` | Stage C |
| `DEF-022` | **P4** | Maintainability | Monolithic Server Action files & sidebar navigation ordering | `app/(dashboard)/master-data/actions.ts` etc. | Phase 04 / 05 |
