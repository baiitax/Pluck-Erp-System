import { NextResponse } from "next/server";

import { AppError } from "@/lib/errors";
import { isEnvironmentConfigured } from "@/lib/env";
import {
  createSignedDocumentDownloadUrl,
  createSignedDocumentUploadUrl,
} from "@/services/documents/storage";

export async function POST(request: Request) {
  if (!isEnvironmentConfigured()) {
    return NextResponse.json({ error: "Storage environment not configured" }, { status: 503 });
  }

  try {
    const body = (await request.json()) as {
      mode?: "download" | "upload";
      bucket?: string;
      objectPath?: string;
      mimeType?: string;
      sizeBytes?: number;
      expiresInSeconds?: number;
    };

    if (body.mode === "upload") {
      const result = await createSignedDocumentUploadUrl({
        bucket: body.bucket ?? "",
        objectPath: body.objectPath ?? "",
        mimeType: body.mimeType ?? "",
        sizeBytes: Number(body.sizeBytes ?? 0),
      });
      return NextResponse.json(result);
    }

    const result = await createSignedDocumentDownloadUrl({
      bucket: body.bucket ?? "",
      objectPath: body.objectPath ?? "",
      expiresInSeconds: body.expiresInSeconds,
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AppError) {
      const status =
        error.code === "UNAUTHENTICATED"
          ? 401
          : error.code === "FORBIDDEN"
            ? 403
            : error.code === "NOT_FOUND"
              ? 404
              : 400;
      return NextResponse.json({ error: error.message }, { status });
    }
    return NextResponse.json({ error: "Unable to process document URL request." }, { status: 500 });
  }
}
