#!/usr/bin/env node
/**
 * Wave 1F Runtime Verification Script — Track C: Real Local Supabase Storage HTTP API (DEF-006)
 *
 * SAFETY GUARD: Refuses to execute unless NEXT_PUBLIC_SUPABASE_URL resolves strictly
 * to localhost / 127.0.0.1 / ::1. Uses disposable binary payloads and cleans up after itself.
 */
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const EXPECTED_BUCKETS = ["export-trade-docs", "operational-docs", "financial-docs", "staff-records"];

function assertLocalUrl(urlStr) {
  if (!urlStr) throw new Error("NEXT_PUBLIC_SUPABASE_URL is required.");
  const parsed = new URL(urlStr);
  if (!new Set(["127.0.0.1", "localhost", "::1"]).has(parsed.hostname)) {
    throw new Error(`SAFETY STOP: Refusing non-local Supabase host "${parsed.hostname}".`);
  }
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  assertLocalUrl(url);
  if (!anonKey || !serviceKey) throw new Error("Local anon and service-role keys are required.");

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const anon = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });

  // 1. Verify all 4 buckets exist and are private
  const { data: buckets, error: bErr } = await admin.storage.listBuckets();
  if (bErr) throw new Error(`listBuckets failed: ${bErr.message}`);
  for (const id of EXPECTED_BUCKETS) {
    const b = (buckets ?? []).find((item) => item.id === id);
    if (!b) throw new Error(`Missing bucket: ${id}`);
    if (b.public !== false) throw new Error(`Bucket ${id} is NOT private!`);
  }

  // 2. Verify anonymous upload is denied
  const sampleBytes = Buffer.from("%PDF-1.4\n%Wave1F-Binary-Integrity-Check\n" + crypto.randomBytes(64).toString("hex"));
  const expectedSha = crypto.createHash("sha256").update(sampleBytes).digest("hex");
  const testPath = `wave1f-verify/${Date.now()}/sample.pdf`;

  const anonUpload = await anon.storage.from("operational-docs").upload(testPath, sampleBytes, {
    contentType: "application/pdf",
  });
  if (!anonUpload.error) {
    throw new Error("SECURITY FAILURE: anonymous upload to operational-docs succeeded!");
  }

  // 3. Create disposable authorized logistics_officer user for upload + signed download + expiry check
  const email = `w1f-storage-${Date.now()}@local.pluck.test`;
  const password = `LocalTest!${crypto.randomBytes(8).toString("hex")}`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) throw new Error(`createUser failed: ${created.error?.message}`);
  const userId = created.data.user.id;

  try {
    await admin.from("profiles").insert({ id: userId, display_name: "Wave 1F Storage Test", account_status: "active" });
    const { data: role } = await admin.from("roles").select("id").eq("code", "logistics_officer").single();
    await admin.from("user_roles").insert({ user_id: userId, role_id: role.id, is_active: true });

    const authed = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const signIn = await authed.auth.signInWithPassword({ email, password });
    if (signIn.error) throw new Error(`signIn failed: ${signIn.error.message}`);

    // Authorized binary upload to operational-docs
    const up = await authed.storage.from("operational-docs").upload(testPath, sampleBytes, {
      contentType: "application/pdf",
    });
    if (up.error) throw new Error(`Authorized binary upload failed: ${up.error.message}`);

    // Cross-bucket upload to financial-docs MUST be denied for logistics_officer
    const crossUp = await authed.storage.from("financial-docs").upload(testPath, sampleBytes, {
      contentType: "application/pdf",
    });
    if (!crossUp.error) throw new Error("SECURITY FAILURE: logistics_officer uploaded into financial-docs!");

    // Short-lived signed URL download + byte-for-byte SHA-256 verification
    const signed = await authed.storage.from("operational-docs").createSignedUrl(testPath, 2);
    if (signed.error || !signed.data?.signedUrl) throw new Error(`createSignedUrl failed: ${signed.error?.message}`);

    const dlRes = await fetch(signed.data.signedUrl);
    if (!dlRes.ok) throw new Error(`Signed URL download returned HTTP ${dlRes.status}`);
    const dlBuf = Buffer.from(await dlRes.arrayBuffer());
    const actualSha = crypto.createHash("sha256").update(dlBuf).digest("hex");
    if (actualSha !== expectedSha) throw new Error("Downloaded bytes SHA-256 mismatch!");

    // Wait 3s for 2s TTL expiry and confirm rejection
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const expiredRes = await fetch(signed.data.signedUrl);
    if (expiredRes.ok) throw new Error("Expired signed URL still returned HTTP 200!");

    console.info("TRACK_C_LOCAL_STORAGE_RUNTIME: PASS");
  } finally {
    await admin.storage.from("operational-docs").remove([testPath]).catch(() => {});
    await admin.from("user_roles").delete().eq("user_id", userId);
    await admin.from("profiles").delete().eq("id", userId);
    await admin.auth.admin.deleteUser(userId);
  }
}

main().catch((err) => {
  console.error("TRACK_C_LOCAL_STORAGE_RUNTIME: FAIL ->", err.message);
  process.exit(1);
});
