import { describe, expect, it } from "vitest";

import {
  clampSignedUrlTtl,
  isPrivateStorageBucket,
  isSafeStorageObjectPath,
  PRIVATE_STORAGE_BUCKETS,
  STORAGE_BUCKET_CONFIG,
  validateUploadMetadata,
} from "@/lib/storage/buckets";

describe("Wave 1C — Private Storage Bucket Policy & Path Validation", () => {
  it("declares exactly the 4 private non-public storage buckets", () => {
    expect([...PRIVATE_STORAGE_BUCKETS]).toEqual([
      "export-trade-docs",
      "operational-docs",
      "financial-docs",
      "staff-records",
    ]);
    for (const bucket of PRIVATE_STORAGE_BUCKETS) {
      expect(STORAGE_BUCKET_CONFIG[bucket].public).toBe(false);
    }
    expect(isPrivateStorageBucket("public-assets")).toBe(false);
  });

  it("rejects path traversal, leading slashes, backslashes, and null bytes", () => {
    expect(isSafeStorageObjectPath("2026/01/invoice-001.pdf")).toBe(true);
    expect(isSafeStorageObjectPath("../secret.pdf")).toBe(false);
    expect(isSafeStorageObjectPath("2026/../secret.pdf")).toBe(false);
    expect(isSafeStorageObjectPath("/leading/slash.pdf")).toBe(false);
    expect(isSafeStorageObjectPath("win\\path.pdf")).toBe(false);
    expect(isSafeStorageObjectPath("bad\0file.pdf")).toBe(false);
  });

  it("enforces per-bucket MIME allowlists and byte size caps", () => {
    expect(
      validateUploadMetadata({
        bucket: "financial-docs",
        objectPath: "2026/stmt.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1024,
      }).ok,
    ).toBe(true);

    expect(
      validateUploadMetadata({
        bucket: "staff-records",
        objectPath: "emp-1/script.html",
        mimeType: "text/html",
        sizeBytes: 512,
      }).ok,
    ).toBe(false);

    expect(
      validateUploadMetadata({
        bucket: "staff-records",
        objectPath: "emp-1/huge.pdf",
        mimeType: "application/pdf",
        sizeBytes: 99 * 1024 * 1024,
      }).ok,
    ).toBe(false);
  });

  it("clamps signed URL TTL strictly between 30s and 300s", () => {
    expect(clampSignedUrlTtl(undefined)).toBe(120);
    expect(clampSignedUrlTtl(5)).toBe(30);
    expect(clampSignedUrlTtl(3600)).toBe(300);
    expect(clampSignedUrlTtl(180)).toBe(180);
  });
});
