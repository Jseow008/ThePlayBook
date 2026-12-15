import "server-only";
import type { NextResponse } from "next/server";
import { ADMIN_MANUAL_UPLOAD_MAX_BYTES, ADMIN_MANUAL_UPLOAD_TOO_LARGE } from "@/lib/admin-manual-upload";
import { apiError } from "@/lib/server/api";

// Leave room for multipart framing without approaching Vercel's request cap.
const MAX_MULTIPART_BYTES = ADMIN_MANUAL_UPLOAD_MAX_BYTES + 100_000;

export async function readManualAdminUpload(
    req: Request,
    requestId: string,
): Promise<{ file: File } | { response: NextResponse }> {
    const invalid = (message: string) => ({
        response: apiError("VALIDATION_ERROR", message, 400, requestId),
    });
    const tooLarge = () => ({
        response: apiError("VALIDATION_ERROR", ADMIN_MANUAL_UPLOAD_TOO_LARGE, 413, requestId),
    });

    const contentType = req.headers.get("content-type");
    if (!req.body || !contentType || contentType.split(";", 1)[0].trim().toLowerCase() !== "multipart/form-data") {
        return invalid("Choose one file to upload.");
    }
    if (Number(req.headers.get("content-length")) > MAX_MULTIPART_BYTES) return tooLarge();

    let received = 0;
    let oversized = false;
    try {
        // Measure actual bytes too: Content-Length can be absent and does not enforce a bound itself.
        const bounded = req.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
            transform(chunk, controller) {
                received += chunk.byteLength;
                if (received > MAX_MULTIPART_BYTES) {
                    oversized = true;
                    throw new Error(ADMIN_MANUAL_UPLOAD_TOO_LARGE);
                }
                controller.enqueue(chunk);
            },
        }));
        const form = await new Response(bounded, { headers: { "Content-Type": contentType } }).formData();
        const files = form.getAll("file");
        const file = files[0];
        if (files.length !== 1 || !file || typeof file === "string") return invalid("Choose one file to upload.");
        if (file.size > ADMIN_MANUAL_UPLOAD_MAX_BYTES) return tooLarge();
        return { file };
    } catch {
        return oversized ? tooLarge() : invalid("Could not read the upload. Choose the file again.");
    }
}
