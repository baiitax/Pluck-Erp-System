/**
 * Private Supabase Storage bucket contracts for Pluck Agro ERP (Wave 1C / DEF-006).
 *
 * Every bucket is strictly PRIVATE (`public = false`). Files are never exposed via public URLs;
 * all downloads and uploads go through server-authorized short-lived signed URLs.
 */

import type { PermissionCode } from "@/lib/permissions/definitions";

export const PRIVATE_STORAGE_BUCKETS = [
  "export-trade-docs",
  "operational-docs",
  "financial-docs",
  "staff-records",
] as const;

export type PrivateStorageBucket = (typeof PRIVATE_STORAGE_BUCKETS)[number];

export type BucketPolicyConfig = {
  id: PrivateStorageBucket;
  label: string;
  public: false;
  maxSizeBytes: number;
  allowedMimeTypes: readonly string[];
  readPermissions: readonly PermissionCode[];
  writePermissions: readonly PermissionCode[];
};

export const STORAGE_BUCKET_CONFIG: Record<PrivateStorageBucket, BucketPolicyConfig> = {
  "export-trade-docs": {
    id: "export-trade-docs",
    label: "Export & Trade Documentation",
    public: false,
    maxSizeBytes: 25 * 1024 * 1024,
    allowedMimeTypes: [
      "application/pdf",
      "image/png",
      "image/jpeg",
      "image/webp",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    readPermissions: ["export.shipment.view", "documents.document.view"],
    writePermissions: ["export.shipment.manage", "documents.document.manage"],
  },
  "operational-docs": {
    id: "operational-docs",
    label: "Operational & Dispatch Records",
    public: false,
    maxSizeBytes: 15 * 1024 * 1024,
    allowedMimeTypes: ["application/pdf", "image/png", "image/jpeg", "image/webp", "text/csv"],
    readPermissions: ["documents.document.view", "dispatch.dispatch.view", "quality.certificate.view"],
    writePermissions: [
      "documents.document.manage",
      "dispatch.dispatch.create",
      "dispatch.dispatch.update",
      "quality.inspection.manage",
    ],
  },
  "financial-docs": {
    id: "financial-docs",
    label: "Financial & Treasury Records",
    public: false,
    maxSizeBytes: 25 * 1024 * 1024,
    allowedMimeTypes: [
      "application/pdf",
      "image/png",
      "image/jpeg",
      "image/webp",
      "text/csv",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ],
    readPermissions: ["finance.journal.view", "treasury.payment.view", "treasury.bank_account.view"],
    writePermissions: [
      "finance.journal.post",
      "treasury.payment.manage",
      "treasury.bank_account.manage",
      "documents.document.manage",
    ],
  },
  "staff-records": {
    id: "staff-records",
    label: "Staff & HR Records",
    public: false,
    maxSizeBytes: 10 * 1024 * 1024,
    allowedMimeTypes: ["application/pdf", "image/png", "image/jpeg", "image/webp"],
    readPermissions: ["employees.employee.view"],
    writePermissions: ["employees.employee.update", "employees.employee.create"],
  },
};

export const MAX_SIGNED_URL_TTL_SECONDS = 300;
export const DEFAULT_SIGNED_URL_TTL_SECONDS = 120;

export function isPrivateStorageBucket(value: string): value is PrivateStorageBucket {
  return (PRIVATE_STORAGE_BUCKETS as readonly string[]).includes(value);
}

/** Validates an object key against path traversal, null bytes, leading slashes, and empty segments. */
export function isSafeStorageObjectPath(objectPath: string): boolean {
  if (!objectPath || objectPath.length > 512) return false;
  if (objectPath.includes("\0") || objectPath.includes("\\")) return false;
  if (objectPath.startsWith("/") || objectPath.endsWith("/")) return false;
  const segments = objectPath.split("/");
  if (segments.some((s) => s.length === 0 || s === "." || s === "..")) return false;
  return /^[a-zA-Z0-9._/-]+$/.test(objectPath);
}

export function validateUploadMetadata(input: {
  bucket: string;
  objectPath: string;
  mimeType: string;
  sizeBytes: number;
}): { ok: true; config: BucketPolicyConfig } | { ok: false; error: string } {
  if (!isPrivateStorageBucket(input.bucket)) {
    return { ok: false, error: `Unknown or unapproved storage bucket: ${input.bucket}` };
  }
  const config = STORAGE_BUCKET_CONFIG[input.bucket];
  if (!isSafeStorageObjectPath(input.objectPath)) {
    return { ok: false, error: "Unsafe storage object path rejected." };
  }
  if (!config.allowedMimeTypes.includes(input.mimeType)) {
    return { ok: false, error: `MIME type ${input.mimeType} is not allowed in ${config.id}.` };
  }
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0 || input.sizeBytes > config.maxSizeBytes) {
    return {
      ok: false,
      error: `File size must be between 1 byte and ${Math.round(config.maxSizeBytes / (1024 * 1024))} MB.`,
    };
  }
  return { ok: true, config };
}

export function clampSignedUrlTtl(seconds?: number): number {
  if (!seconds || !Number.isFinite(seconds)) return DEFAULT_SIGNED_URL_TTL_SECONDS;
  return Math.max(30, Math.min(MAX_SIGNED_URL_TTL_SECONDS, Math.floor(seconds)));
}
