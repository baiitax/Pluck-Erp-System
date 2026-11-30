# Repository & Environment State Audit (`2026-11-29`)

## 1. Local Workspace (`/home/user`)
- **Git Status:** `/home/user` is **NOT** a Git repository (no `.git` directory, no `package.json`, no `app/`, no `supabase/`).
- **Contents:** Only `/home/user/docs/` (`phase-00/`, `phase-01/`, `project-review/`, and newly authored `remediation/`) plus `.config/`.
- **Disk Capacity:** `/home/user` and `/var/tmp` sit on `/dev/root` (`21 GB` free); `/tmp` is a `992 MB` `tmpfs` (unsuitable for `npm ci` alongside large clones).

## 2. Legacy Repository (`https://github.com/baiitax/pluck_erp`)
- **Visibility (`P0`):** **PUBLICLY ACCESSIBLE** via anonymous `git clone` on `2026-11-29`.
- **HEAD Commit:** `cb0e0db67b8d1f9986fe68afb94cfaecd181e1d7` (`2026-09-01 15:29:35 +0100`, `"chore: ignore environment files"`).
- **Working Tree (Read-Only Audit Copy at `/var/tmp/audit-repos/pluck_erp`):** Clean (`0` modified files).
- **Live cPanel / MySQL Access:** **UNAVAILABLE** (no live DB credentials used or tested; SQL dump is ~3 months stale as of `2026-11-29`).

## 3. Target Implementation Repository (`https://github.com/baiitax/Pluck-Agro-ERP`)
- **Visibility (`P0`):** **PUBLICLY ACCESSIBLE** via anonymous `git clone` on `2026-11-29`.
- **HEAD Commit:** `68302a64725b464b8ecd93f40f6e6ff6fc073ed1` (`2026-11-18 01:15:24 +0000`, `"feat(quality): Phase 5 — quality management, lab inspection, NCR/CAPA, certificates and quality release"`).
- **Working Tree (Read-Only Audit Copy at `/var/tmp/audit-repos/Pluck-Agro-ERP`):** Clean (`0` modified files).
- **Tracked Environment Template:** `.env.example` only (no `.env.local` tracked), **HOWEVER** `docs/live-users-and-vercel.md` (`7,293` bytes) exposes live Vercel URL, account emails, and credential strings (`DEF-001` STILL OPEN).

## 4. Connected Cloud Platforms (Not Mutated)
- **Supabase:** Two dev/paused projects previously observed (`popvxafflgoxraybxxqj`, `zttcwuwrxwnfthmxjzwm`), free-tier pause caused HTTP 503 on `/api/health` (`DEF-002`, `RSK-005`), and insecure auth configs (`DEF-005`). Untouched during Stage A.
- **Vercel:** Connector token previously returned `Access denied` (`RSK-008`). Untouched during Stage A.
