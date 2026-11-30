#!/usr/bin/env node
/**
 * Wave 1F Runtime Verification Script — Track B: Real Local Supabase GoTrue & MFA (AD-03 / DEF-003)
 *
 * SAFETY GUARD: Refuses to execute unless NEXT_PUBLIC_SUPABASE_URL resolves strictly
 * to localhost / 127.0.0.1 / ::1. Never prints raw TOTP secrets or credentials.
 *
 * Prerequisites on a Docker-enabled local workstation:
 *   1. `supabase start` && `supabase db reset`
 *   2. Export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
 *      NEXT_PUBLIC_SUPABASE_ANON_KEY=<local-anon-key>
 *      SUPABASE_SERVICE_ROLE_KEY=<local-service-role-key>
 *   3. `node scripts/wave1f/verify-gotrue-mfa.mjs`
 */
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";

function assertLocalUrl(urlStr) {
  if (!urlStr) throw new Error("NEXT_PUBLIC_SUPABASE_URL is required.");
  const parsed = new URL(urlStr);
  const allowed = new Set(["127.0.0.1", "localhost", "::1"]);
  if (!allowed.has(parsed.hostname)) {
    throw new Error(`SAFETY STOP: Refusing non-local Supabase host "${parsed.hostname}".`);
  }
}

/** RFC 6238 TOTP generator for disposable local test verification only (never logs secret). */
function generateTotp(base32Secret, stepSeconds = 30) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const cleaned = base32Secret.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = "";
  for (const ch of cleaned) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  const key = Buffer.from(bytes);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 1000 / stepSeconds)));
  const hmac = crypto.createHmac("sha1", key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = ((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
  return code;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  assertLocalUrl(url);
  if (!anonKey || !serviceKey) {
    throw new Error("Local NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are required.");
  }

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const email = `w1f-mfa-${Date.now()}@local.pluck.test`;
  const password = `LocalTest!${crypto.randomBytes(8).toString("hex")}`;

  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) throw new Error(`createUser failed: ${created.error?.message}`);
  const userId = created.data.user.id;

  try {
    // Seed profile + super_administrator role (AD-03 requires_mfa = true)
    await admin.from("profiles").insert({ id: userId, display_name: "Wave 1F MFA Test", account_status: "active" });
    const { data: role } = await admin.from("roles").select("id").eq("code", "super_administrator").single();
    await admin.from("user_roles").insert({ user_id: userId, role_id: role.id, is_active: true });

    // 1. Sign in at AAL1
    const userClient = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const signIn = await userClient.auth.signInWithPassword({ email, password });
    if (signIn.error || !signIn.data.session) throw new Error(`signIn failed: ${signIn.error?.message}`);

    // 2. Verify AAL1 can read own role (W1E-002) while operational data is denied
    const { data: ownRoles } = await userClient.from("roles").select("code, requires_mfa");
    const { data: aal1Depts } = await userClient.from("departments").select("id");
    if (!ownRoles?.some((r) => r.code === "super_administrator" && r.requires_mfa)) {
      throw new Error("W1E-002 regression: AAL1 privileged user could not resolve requires_mfa role.");
    }
    if ((aal1Depts ?? []).length > 0) {
      throw new Error("AD-03 violation: AAL1 privileged user read departments before MFA!");
    }

    // 3. Enroll TOTP & elevate to AAL2
    const enrolled = await userClient.auth.mfa.enroll({ factorType: "totp", friendlyName: "W1F Local Test" });
    if (enrolled.error || !enrolled.data) throw new Error(`mfa.enroll failed: ${enrolled.error?.message}`);
    const totpCode = generateTotp(enrolled.data.totp.secret);
    const verified = await userClient.auth.mfa.challengeAndVerify({ factorId: enrolled.data.id, code: totpCode });
    if (verified.error) throw new Error(`mfa.challengeAndVerify failed: ${verified.error.message}`);

    const aal = await userClient.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal.data?.currentLevel !== "aal2") {
      throw new Error(`Expected AAL2 after TOTP verification, got ${aal.data?.currentLevel}`);
    }

    // 4. Verify refresh-token & session revocation via admin_revoke_user_sessions (W1E-005)
    const oldRefresh = signIn.data.session.refresh_token;
    const cutoffIso = new Date(Math.ceil(Date.now() / 1000) * 1000 + 1000).toISOString();
    await admin.from("profiles").update({ sessions_valid_after: cutoffIso }).eq("id", userId);
    const rpcRes = await admin.rpc("admin_revoke_user_sessions", { p_user_id: userId });
    if (rpcRes.error) throw new Error(`admin_revoke_user_sessions failed: ${rpcRes.error.message}`);

    const refreshAttempt = await userClient.auth.refreshSession({ refresh_token: oldRefresh });
    if (!refreshAttempt.error) {
      throw new Error("W1E-005 violation: revoked refresh token was still accepted by GoTrue!");
    }

    console.info("TRACK_B_LOCAL_GOTRUE_MFA: PASS");
  } finally {
    await admin.from("user_roles").delete().eq("user_id", userId);
    await admin.from("profiles").delete().eq("id", userId);
    await admin.auth.admin.deleteUser(userId);
  }
}

main().catch((err) => {
  console.error("TRACK_B_LOCAL_GOTRUE_MFA: FAIL ->", err.message);
  process.exit(1);
});
