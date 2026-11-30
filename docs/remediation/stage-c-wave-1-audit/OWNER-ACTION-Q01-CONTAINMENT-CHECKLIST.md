# Owner Action Checklist — `Q-01` P0 Security Containment (OWNER-EXECUTED ONLY)

**Status:** **`UNRESOLVED — OWNER ACTION PENDING`**  
**Ownership Boundary (Section 3):** Engineering MUST NOT privatize repositories, rotate production credentials, or touch production accounts. This checklist equips the Project Owner to execute containment cleanly and provide auditable closure evidence. *(Zero actual secrets are reproduced below.)*

## 1. Affected Repositories (Both Confirmed Publicly Cloneable on `2026-11-29`)
1. `https://github.com/baiitax/pluck_erp` *(contains legacy PHP source, embedded MySQL credentials, and `sql/pluckag1_erp_system.sql` with 3,077 production rows & 5/6 plaintext staff passwords)*
2. `https://github.com/baiitax/Pluck-Agro-ERP` *(contains `docs/live-users-and-vercel.md` exposing live ERP URL, account emails & credential strings)*

## 2. Potentially Exposed Credential Categories
- Legacy cPanel / MySQL database username, password, host (`pluckag1_erp_system`).
- All `6` legacy ERP staff passwords in `employee_table` (`4` Management Admin + `2` Operations Staff).
- All live ERP 2.0 user account passwords documented in `Pluck-Agro-ERP/docs/live-users-and-vercel.md`.
- Any Supabase `service_role` keys, anon keys (if paired with weak RLS), database passwords, or Personal Access Tokens previously pasted in Git/chat.
- Any Vercel deployment tokens or GitHub PATs previously exposed in chat or local configs.

## 3. Mandatory Rotation Order (Execute Strictly in Sequence)
1. **Step 1 — Privatize Both GitHub Repositories Immediately:**
   - GitHub → `baiitax/pluck_erp` → Settings → Danger Zone → Change visibility → **Private**.
   - GitHub → `baiitax/Pluck-Agro-ERP` → Settings → Danger Zone → Change visibility → **Private**.
2. **Step 2 — Rotate Legacy Production Infrastructure (`pluck_erp`):**
   - Change live cPanel MySQL DB password and update legacy `init/` config on live server (not in Git).
   - Reset passwords for all `6` legacy staff accounts (avoid reusing any password across systems).
3. **Step 3 — Rotate Target Cloud Credentials (`Pluck-Agro-ERP`):**
   - Reset Supabase DB password and rotate Supabase API keys (`service_role` + JWT secret if exposed) on affected Supabase project(s).
   - Reset all live ERP 2.0 user passwords listed in `docs/live-users-and-vercel.md` and revoke all active sessions.
   - Rotate any exposed GitHub PATs / Vercel tokens and update Vercel Environment Variables with fresh secrets only.
4. **Step 4 — Purge Secrets From Git History:**
   - Remove `docs/live-users-and-vercel.md` credentials and `sql/pluckag1_erp_system.sql` from tracked Git history using `git filter-repo` (or BFG Repo-Cleaner) on both private repos and enable GitHub Secret Scanning + Push Protection.

## 4. Dependency Impact
- Updating legacy MySQL password requires updating the live cPanel PHP DB connection config simultaneously to avoid legacy ERP downtime.
- Rotating Supabase keys requires updating Vercel Environment Variables and triggering a redeploy (ONLY after live DB migrations are verified synchronized).

## 5. Verification Steps & Required Evidence to Close `Q-01`
Please supply confirmation of all 5 items below so `Q-01` & `DEF-001` can transition from `UNRESOLVED` to `CONTAINED / CLOSED`:
- [ ] Anonymous `git ls-remote https://github.com/baiitax/pluck_erp.git` returns `Authentication failed` / `Repository not found`.
- [ ] Anonymous `git ls-remote https://github.com/baiitax/Pluck-Agro-ERP.git` returns `Authentication failed` / `Repository not found`.
- [ ] Written owner confirmation + timestamp that legacy MySQL password, all 6 legacy staff passwords, live ERP 2.0 passwords, and Supabase/Vercel/GitHub tokens have been rotated.
- [ ] Confirmation that GitHub Secret Scanning / Push Protection is enabled on both private repos and `docs/live-users-and-vercel.md` credentials are purged.
- [ ] Confirmation that legacy live ERP and target dev/staging env vars work with rotated credentials.
