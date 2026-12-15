import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as uploadImage } from "@/app/api/admin/upload/route";
import { POST as uploadAudio } from "@/app/api/admin/upload-audio/route";

const mocks = vi.hoisted(() => ({
    auth: vi.fn(),
    rateLimit: vi.fn(),
    client: vi.fn(),
    from: vi.fn(),
    upload: vi.fn(),
    publicUrl: vi.fn(),
    log: vi.fn(),
}));
vi.mock("@/lib/admin/auth", () => ({ verifyAdminSession: mocks.auth }));
vi.mock("@/lib/supabase/admin", () => ({ getAdminClient: mocks.client }));
vi.mock("@/lib/server/rate-limit", () => ({ rateLimit: mocks.rateLimit }));
vi.mock("@/lib/server/api", async (original) => ({
    ...await original<typeof import("@/lib/server/api")>(), logApiError: mocks.log,
}));

const limit = 4_000_000;
const envelopeLimit = 4_100_000;
const boundary = "netflux-manual-upload-fixture";

function filePart(size: number, name: string, mime: string) {
    return Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: ${mime}\r\n\r\n`),
        Buffer.alloc(size),
        Buffer.from("\r\n"),
    ]);
}

function formRequest(path: string, parts: Buffer[], statedLength?: number, streamed = false) {
    const bytes = Buffer.concat([...parts, Buffer.from(`--${boundary}--\r\n`)]);
    const headers = new Headers({ "Content-Type": `multipart/form-data; boundary=${boundary}` });
    if (statedLength !== undefined) headers.set("Content-Length", String(statedLength));
    // Feed more than one chunk to also test the actual streamed envelope limit.
    const body = streamed ? new ReadableStream<Uint8Array>({
        start(controller) {
            controller.enqueue(bytes.subarray(0, 3_000_000));
            controller.enqueue(bytes.subarray(3_000_000));
            controller.close();
        },
    }) : bytes;
    return new NextRequest(`http://localhost${path}`, { method: "POST", headers, body });
}

const routes = [
    { kind: "images", name: "cover.png", mime: "image/png", bucket: "media", path: "/api/admin/upload", route: uploadImage, objectPath: /^covers\/\d+-[0-9a-f-]+\.png$/ },
    { kind: "audio", name: "narration.mp3", mime: "audio/mpeg", bucket: "audio", path: "/api/admin/upload-audio", route: uploadAudio, objectPath: /^\d+-[0-9a-f-]+\.mp3$/ },
];

describe.each(routes)("manual Admin upload: $kind", ({ name, mime, bucket, path, route, objectPath }) => {
    beforeEach(() => {
        vi.resetAllMocks();
        mocks.auth.mockResolvedValue(true);
        mocks.rateLimit.mockResolvedValue({ success: true });
        mocks.client.mockReturnValue({ storage: { from: mocks.from } });
        mocks.from.mockReturnValue({ upload: mocks.upload, getPublicUrl: mocks.publicUrl });
        mocks.upload.mockResolvedValue({ error: null });
        mocks.publicUrl.mockImplementation((key: string) => ({
            data: { publicUrl: `https://storage.example/object/public/${bucket}/${key}` },
        }));
    });

    it.each([512, limit])("uses the existing storage destination for a %i-byte file", async (size) => {
        const req = formRequest(path, [filePart(size, name, mime)]);
        const result = await route(req);

        expect(result.status, await result.clone().text()).toBe(200);
        expect(mocks.from).toHaveBeenCalledWith(bucket);
        expect(mocks.upload).toHaveBeenCalledExactlyOnceWith(
            expect.stringMatching(objectPath),
            expect.objectContaining({ name, type: mime, size }),
            { contentType: mime, upsert: false },
        );
        const key = mocks.upload.mock.calls[0][0];
        await expect(result.json()).resolves.toEqual({ url: `https://storage.example/object/public/${bucket}/${key}` });
    });

    it("rejects a file one byte over 4 MB even though the request envelope fits", async () => {
        const req = formRequest(path, [filePart(limit + 1, name, mime)]);
        const result = await route(req);

        expect(result.status).toBe(413);
        await expect(result.json()).resolves.toMatchObject({
            error: { message: "File too large. Choose a file no larger than 4 MB." },
        });
        expect(mocks.client).not.toHaveBeenCalled();
    });

    it.each([undefined, 4_100_000])("measures multipart bytes regardless of the stated length: %s", async (length) => {
        const req = formRequest(path, [filePart(envelopeLimit, name, mime)], length, true);

        expect((await route(req)).status).toBe(413);
        expect(req.bodyUsed).toBe(true);
        expect(mocks.client).not.toHaveBeenCalled();
    });

    it("rejects a declared oversize envelope without reading the body", async () => {
        const req = formRequest(path, [filePart(512, name, mime)], envelopeLimit + 1);

        expect((await route(req)).status).toBe(413);
        expect(req.bodyUsed).toBe(false);
        expect(mocks.client).not.toHaveBeenCalled();
    });

    it("keeps rate limiting and admin session verification ahead of body consumption", async () => {
        const unauthorized = formRequest(path, [filePart(512, name, mime)]);
        mocks.auth.mockResolvedValueOnce(false);
        expect((await route(unauthorized)).status).toBe(401);
        expect(unauthorized.bodyUsed).toBe(false);

        const rateLimited = formRequest(path, [filePart(512, name, mime)]);
        mocks.rateLimit.mockResolvedValueOnce({ success: false, retryAfterMs: 5_000 });
        const result = await route(rateLimited);
        expect(result.status).toBe(429);
        expect(result.headers.get("retry-after")).toBe("5");
        expect(rateLimited.bodyUsed).toBe(false);
        expect(mocks.auth).toHaveBeenCalledTimes(1);
        expect(mocks.client).not.toHaveBeenCalled();
    });

    it("refuses non-files, multiple files, wrong MIME, and wrong extensions", async () => {
        const textPart = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"\r\n\r\ntext\r\n`);
        const file = filePart(512, name, mime);
        for (const parts of [[textPart], [file, file], [filePart(512, name, "text/plain")], [filePart(512, "upload.txt", mime)]]) {
            const result = await route(formRequest(path, parts));
            expect(result.status).toBe(400);
        }
        expect(mocks.client).not.toHaveBeenCalled();
    });

    it("does not return a replacement URL when storage fails", async () => {
        mocks.upload.mockResolvedValueOnce({ error: new Error("Test Storage unavailable") });
        const result = await route(formRequest(path, [filePart(512, name, mime)]));

        expect(result.status).toBe(500);
        await expect(result.json()).resolves.toMatchObject({ error: { message: "Upload failed" } });
        expect(mocks.publicUrl).not.toHaveBeenCalled();
    });
});
