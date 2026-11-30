# Wave 1 Dependency & Critical Path Map

```mermaid
flowchart TB
    G0["Owner Authorization Gate<br/>(Stage C Sign-Off + Wave 1 Go-Ahead)"] --> W1A["Wave 1A: Governance & Phase 01 Docs<br/>(DEF-023..DEF-026 + Local Repo Setup)"]
    W1A --> W1B["Wave 1B: Security Hardening (P0/P1)<br/>DEF-003, DEF-004, DEF-010, DEF-011,<br/>DEF-012, DEF-018, AD-03 MFA + RLS Tests"]
    W1B --> W1C["Wave 1C: Non-Disputed DB & Storage<br/>4 Private Storage Buckets (DEF-009),<br/>Tickets, Base Bank/Dispatch/Export DDL"]
    W1B --> W1D["Wave 1D: Dual-Portal Shell & Design System<br/>/management/** & /operations/** (DEF-006),<br/>react-icons, Dark Mode, Search, Notifs (DEF-014..016)"]
    W1C --> W2["Wave 2 Gate (BLOCKED until Q-03..Q-15, AD-04)<br/>Disputed Formulas, 9-Grade Production, Valuation, Finance, PDFs"]
    W1D --> W2
    Q01["Owner Q-01 Containment + AD-02 Pro Tier"] -.->|"Blocks ALL Cloud/Staging/Prod Actions"| CLOUD["Hosted Supabase Config (DEF-005)<br/>& Live Deploy Sync (DEF-002)"]
```

## Mandatory Sequencing Rules
1. **Wave 1B MUST precede Wave 1C & Wave 1D:** Storage RLS policies (`Wave 1C`) and Dual-Portal layouts/guards (`Wave 1D`) MUST call the hardened `private.is_active_principal()`, `auth.portal.management`/`auth.portal.operations` permissions, and `requireAal2IfPrivileged()` built in `Wave 1B`.
2. **Wave 1C & Wave 1D can run in parallel AFTER Wave 1B merges** in isolated local development.
3. **Cloud/Hosted Supabase Auth Config (`DEF-005`) & Live Migration Sync (`DEF-002`)** are strictly separated from local Wave 1B code/migrations and remain **BLOCKED** until Owner supplies `Q-01` containment evidence and grants separate cloud authorization.
4. **Wave 2 Disputed Views/RPCs** remain strictly isolated and **BLOCKED** until `Q-03`–`Q-13` and `AD-04` are formally signed off.
