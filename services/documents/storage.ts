import "server-only";

import { AppError } from "@/lib/errors";
import {
  clampSignedUrlTtl,
  isPrivateStorageBucket,
  isSafeStorageObjectPath,
  STORAGE_BUCKET_CONFIG,
  validateUploadMetadata,
  type PrivateStorageBucket,
} from "@/lib/storage/buckets";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { recordAuditEvent } from "@/services/audit/record-audit-event";
import { requireActiveProfile } from "@/services/authorization";
import type { AuthenticatedUser } from "@/types/auth.types";

const UUID_PREFIX_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function hasDirectBucketReadAccess(
  principal: AuthenticatedUser,
  bucket: PrivateStorageBucket,
  objectPath: string,
): boolean {
  const cfg = STORAGE_BUCKET_CONFIG[bucket];
  if (cfg.readPermissions.some((perm) => principal.permissions.has(perm))) {
    return true;
  }
  // Staff may read their own private prefix in staff-records.
  return bucket === "staff-records" && objectPath.split("/")[0] === principal.user.id;
}

function assertBucketWriteAccess(
  principal: AuthenticatedUser,
  bucket: PrivateStorageBucket,
  objectPath: string,
): void {
  if (!principal.permissions.has("documents.storage.upload")) {
    throw new AppError("FORBIDDEN", "You do not have permission to upload documents.");
  }
  const cfg = STORAGE_BUCKET_CONFIG[bucket];
  const hasPerm = cfg.writePermissions.some((perm) => principal.permissions.has(perm));
  if (!hasPerm) {
    throw new AppError("FORBIDDEN", `You do not have write permission for bucket ${bucket}.`);
  }
  // W1E-009: Enforce structured `<profile_uuid>/<filename>` namespace in staff-records.
  if (bucket === "staff-records") {
    const firstSegment = objectPath.split("/")[0] ?? "";
    if (!UUID_PREFIX_RE.test(firstSegment) || !objectPath.includes("/")) {
      throw new AppError(
        "VALIDATION_ERROR",
        "staff-records object paths must be scoped under '<profile-uuid>/<filename>'.",
      );
    }
  }
}

/**
 * Generates a short-lived signed download URL for an authorized private object.
 * Never returns public bucket URLs; enforces bucket RBAC OR RLS-verified ENTITY-scoped
 * `public.documents` visibility (W1E-009) + path safety + audit logging.
 */
export async function createSignedDocumentDownloadUrl(input: {
  bucket: string;
  objectPath: string;
  expiresInSeconds?: number;
}): Promise<{ signedUrl: string; expiresInSeconds: number }> {
  const principal = await requireActiveProfile();
  if (!isPrivateStorageBucket(input.bucket)) {
    throw new AppError("VALIDATION_ERROR", "Invalid private storage bucket.");
  }
  if (!isSafeStorageObjectPath(input.objectPath)) {
    throw new AppError("VALIDATION_ERROR", "Unsafe storage object path.");
  }

  const supabase = await createSupabaseServerClient();

  if (!hasDirectBucketReadAccess(principal, input.bucket, input.objectPath)) {
    // W1E-009: Check whether the caller holds ENTITY-scoped read access via `public.documents` RLS.
    const { data: docRow } = await supabase
      .from("documents")
      .select("id")
      .eq("bucket_id", input.bucket)
      .eq("object_path", input.objectPath)
      .maybeSingle<{ id: string }>();

    if (!docRow) {
      throw new AppError("FORBIDDEN", `You do not have read permission for bucket ${input.bucket}.`);
    }
  }

  const ttl = clampSignedUrlTtl(input.expiresInSeconds);
  const { data, error } = await supabase.storage
    .from(input.bucket)
    .createSignedUrl(input.objectPath, ttl);

  if (error || !data?.signedUrl) {
    throw new AppError("NOT_FOUND", error?.message ?? "Could not issue signed download URL.");
  }

  await recordAuditEvent({
    actorUserId: principal.user.id,
    actorEmployeeId: principal.employee?.id ?? null,
    action: "document.signed_url_issued",
    eventCategory: "general",
    severity: "info",
    module: "documents",
    entityType: "storage_object",
    description: `Issued ${ttl}s signed download URL for ${input.bucket}/${input.objectPath}`,
    metadata: { bucket: input.bucket, object_path: input.objectPath, ttl_seconds: ttl },
  });

  return { signedUrl: data.signedUrl, expiresInSeconds: ttl };
}

/**
 * Generates a short-lived signed upload URL after validating bucket, MIME type, size, path, and RBAC.
 */
export async function createSignedDocumentUploadUrl(input: {
  bucket: string;
  objectPath: string;
  mimeType: string;
  sizeBytes: number;
}): Promise<{ signedUrl: string; token: string; path: string }> {
  const principal = await requireActiveProfile();
  const check = validateUploadMetadata(input);
  if (!check.ok) {
    throw new AppError("VALIDATION_ERROR", check.error);
  }

  assertBucketWriteAccess(principal, check.config.id, input.objectPath);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.storage
    .from(check.config.id)
    .createSignedUploadUrl(input.objectPath);

  if (error || !data) {
    throw new AppError("CONFLICT", error?.message ?? "Could not issue signed upload URL.");
  }

  await recordAuditEvent({
    actorUserId: principal.user.id,
    actorEmployeeId: principal.employee?.id ?? null,
    action: "document.upload_url_issued",
    eventCategory: "general",
    severity: "info",
    module: "documents",
    entityType: "storage_object",
    description: `Issued signed upload URL for ${check.config.id}/${input.objectPath}`,
    metadata: {
      bucket: check.config.id,
      object_path: input.objectPath,
      mime_type: input.mimeType,
      size_bytes: input.sizeBytes,
    },
  });

  return { signedUrl: data.signedUrl, token: data.token, path: data.path };
}

/**
 * Registers a `public.documents` metadata record paired with an uploaded private Storage object (W1E-009).
 */
export async function registerDocumentMetadata(input: {
  bucket: string;
  objectPath: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  entityType: string;
  entityId?: string | null;
  sha256Checksum?: string | null;
  title?: string | null;
  description?: string | null;
}): Promise<{ id: string }> {
  const principal = await requireActiveProfile();
  const check = validateUploadMetadata({
    bucket: input.bucket,
    objectPath: input.objectPath,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
  });
  if (!check.ok) {
    throw new AppError("VALIDATION_ERROR", check.error);
  }
  assertBucketWriteAccess(principal, check.config.id, input.objectPath);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("documents")
    .insert({
      bucket_id: check.config.id,
      object_path: input.objectPath,
      original_filename: input.originalFilename,
      mime_type: input.mimeType,
      size_bytes: input.sizeBytes,
      sha256_checksum: input.sha256Checksum ?? null,
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      title: input.title ?? null,
      description: input.description ?? null,
      uploaded_by: principal.user.id,
    })
    .select("id")
    .single<{ id: string }>();

  if (error || !data) {
    throw new AppError("CONFLICT", error?.message ?? "Could not register document metadata.");
  }

  return data;
}
