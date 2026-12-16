import sharp from "sharp";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
    buildStoryImageRenderVersion,
    buildStoryImageStoragePath,
    renderStoryImageJpeg,
    STORY_IMAGE_HEIGHT,
    STORY_IMAGE_WIDTH,
} from "@/lib/server/story-image-renderer";

const content = {
    id: "11111111-1111-1111-1111-111111111111",
    title: "Atomic Habits Summary",
    author: "James Clear",
    category: "Personal Growth",
    cover_image_url: null,
    type: "book",
    duration_seconds: 720,
};

beforeAll(() => {
    vi.stubGlobal("TextEncoder", class {
        encode(value: string) {
            return Buffer.from(value);
        }
    });
});

describe("story image renderer", () => {
    it("creates a stable version and deterministic storage path", () => {
        const version = buildStoryImageRenderVersion(content);

        expect(version).toMatch(/^[a-f0-9]{24}$/);
        expect(buildStoryImageRenderVersion({ ...content })).toBe(version);
        expect(buildStoryImageStoragePath(content.id, version)).toBe(
            `story-images/${content.id}/${version}.jpg`
        );
    });

    it("changes the version when an image-affecting field changes", () => {
        const version = buildStoryImageRenderVersion(content);

        expect(buildStoryImageRenderVersion({ ...content, title: "A revised title" })).not.toBe(version);
        expect(buildStoryImageRenderVersion({ ...content, duration_seconds: 360 })).not.toBe(version);
        expect(buildStoryImageRenderVersion({ ...content, cover_image_url: "https://example.com/cover.jpg" })).not.toBe(version);
    });

    it("renders a share-compatible 1080 by 1920 JPEG", async () => {
        const jpeg = await renderStoryImageJpeg(content);
        const metadata = await sharp(jpeg).metadata();

        expect(metadata.format).toBe("jpeg");
        expect(metadata.width).toBe(STORY_IMAGE_WIDTH);
        expect(metadata.height).toBe(STORY_IMAGE_HEIGHT);
        expect(jpeg.byteLength).toBeLessThan(5 * 1024 * 1024);
    }, 30_000);

    it("uses a grey format label and the folded-page logo above a centred domain only", async () => {
        const jpeg = await renderStoryImageJpeg(content);
        const strip = (top: number, height: number) => sharp(jpeg)
            .extract({ left: 0, top, width: STORY_IMAGE_WIDTH, height })
            .raw().toBuffer();

        // Allow for JPEG colour variation around the lettering and blue page edge.
        const label = await strip(130, 55);
        const lettering = label.filter((red, i) => i % 3 === 0 && red > 150);
        expect(lettering.length).toBeGreaterThan(100);
        expect(label.some((red, i) => i % 3 === 0 && red > 150 &&
            Math.abs(red - label[i + 2]) > 30)).toBe(false);
        const logo = await strip(1640, 80);
        expect(logo.some((red, i) => i % 3 === 0 && logo[i + 2] - red > 75)).toBe(true);

        // A missing domain or the old CTA would fall outside these bounds.
        const domain = await strip(1725, 45);
        const columns = new Set<number>();
        for (let i = 0; i < domain.length; i += 3) {
            if (domain[i] > 100) columns.add((i / 3) % STORY_IMAGE_WIDTH);
        }
        expect(Math.min(...columns)).toBeCloseTo(460, -1);
        expect(Math.max(...columns)).toBeCloseTo(620, -1);
    }, 30_000);

    it("accents only the reading time and omits the accent without a duration", async () => {
        async function goldColumns(duration_seconds: number | null) {
            const jpeg = await renderStoryImageJpeg({ ...content, duration_seconds });
            const pixels = await sharp(jpeg)
                .extract({ left: 0, top: 1190, width: STORY_IMAGE_WIDTH, height: 400 })
                .raw().toBuffer();
            const columns = new Set<number>();
            for (let i = 0; i < pixels.length; i += 3) {
                const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
                if (r > 160 && r - g > 15 && g - b > 25) columns.add((i / 3) % STORY_IMAGE_WIDTH);
            }
            return columns;
        }

        // In "Personal Growth · 12 min read" only the time sits right of centre.
        const columns = await goldColumns(720);
        expect(columns.size).toBeGreaterThan(50);
        expect(Math.min(...columns)).toBeGreaterThan(STORY_IMAGE_WIDTH / 2);
        expect((await goldColumns(null)).size).toBe(0);
    }, 30_000);

    it("keeps the broad background uniformly charcoal after JPEG encoding", async () => {
        const jpeg = await renderStoryImageJpeg(content);
        const { data } = await sharp(jpeg)
            .extract({ left: 40, top: 1500, width: 1, height: 400 })
            .raw()
            .toBuffer({ resolveWithObject: true });
        const colors = new Set<string>();
        for (let offset = 0; offset < data.length; offset += 3) {
            colors.add(data.subarray(offset, offset + 3).toString("hex"));
        }
        expect(colors.size).toBe(1);
        expect([...colors][0]).toBe("111113");
    }, 30_000);

    it("renders the remainder of long author credits instead of the previous ellipsis", async () => {
        const author = "Ben Gilbert and David Rosenthal with Jamie Dimon, Andrew Ross Sorkin, Meredith Kopit Levien, and Barry Diller";
        const title = "How to Protect Focus When Distraction Is One Tap Away ".repeat(5).trim();
        const full = await renderStoryImageJpeg({ ...content, title, author });
        const truncated = await renderStoryImageJpeg({ ...content, title, author: `${author.slice(0, 45)}...` });
        expect(full.equals(truncated)).toBe(false);
        const footer = (jpeg: Buffer) => sharp(jpeg)
            .extract({ left: 0, top: 1632, width: STORY_IMAGE_WIDTH, height: 160 })
            .raw().toBuffer();
        expect((await footer(full)).equals(await footer(truncated))).toBe(true);
    }, 30_000);
});
