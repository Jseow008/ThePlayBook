import { createHash } from "node:crypto";
import { ImageResponse } from "next/og";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";
import {
    buildCoverFallback,
    cacheControl,
    encodeJpegImageResponse,
    fontPromise,
    getImageDataUrl,
    loadShareWordmark,
    normalizeLabel,
    shareCardStyle,
} from "@/lib/server/og-image-rendering";

export interface StoryImageContent {
    id: string;
    title: string;
    author: string | null;
    category: string | null;
    cover_image_url: string | null;
    type: string;
    duration_seconds: number | null;
}

export const STORY_IMAGE_WIDTH = 1080;
export const STORY_IMAGE_HEIGHT = 1920;
export const STORY_IMAGE_JPEG_QUALITY = 85;
export const STORY_IMAGE_TEMPLATE_VERSION = "story-jpeg-v7";
export const STORY_IMAGE_STORAGE_PREFIX = "story-images";
export const STORY_IMAGE_CONTENT_TYPE = "image/jpeg";

const wordmark = { width: 240, height: 72 };
let wordmarkPromise: Promise<string> | undefined;

function storyTitleSize(title: string) {
    // Leave space for multi-line credits above the fixed wordmark and domain.
    if (title.length > 180) return 38;
    if (title.length > 110) return 48;
    return title.length > 58 ? 60 : 76;
}

export function buildStoryImageRenderVersion(content: StoryImageContent) {
    const renderInput = JSON.stringify({
        template: STORY_IMAGE_TEMPLATE_VERSION,
        title: content.title,
        author: content.author,
        category: content.category,
        type: content.type,
        durationSeconds: content.duration_seconds,
        coverImageUrl: content.cover_image_url,
    });

    return createHash("sha256").update(renderInput).digest("hex").slice(0, 24);
}

export function buildStoryImageStoragePath(contentId: string, renderVersion: string) {
    return `${STORY_IMAGE_STORAGE_PREFIX}/${contentId}/${renderVersion}.jpg`;
}

export async function createStoryImageJpegResponse(content: StoryImageContent) {
    wordmarkPromise ??= loadShareWordmark(wordmark);
    const [fonts, logo] = await Promise.all([fontPromise, wordmarkPromise]);
    const uiFont = fonts.some((font) => font.name === "Inter") ? "Inter" : "sans-serif";
    const brandFont = fonts.some((font) => font.name === "Outfit") ? "Outfit" : uiFont;
    const title = content.title;
    const author = content.author || APP_TAGLINE;
    const category = normalizeLabel(content.category ?? content.type);
    const readingMinutes = content.duration_seconds
        ? Math.max(1, Math.round(content.duration_seconds / 60))
        : null;
    const coverImageSrc = content.cover_image_url ? await getImageDataUrl(content.cover_image_url) : null;
    const hasCover = Boolean(coverImageSrc);

    const image = new ImageResponse(
        (
            <div
                style={{
                    background: shareCardStyle.background,
                    color: "#fafafa",
                    display: "flex",
                    flexDirection: "column",
                    fontFamily: uiFont,
                    height: "100%",
                    overflow: "hidden",
                    padding: "140px 80px 160px",
                    width: "100%",
                }}
            >
                <div
                    style={{
                        alignItems: "center",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "flex-start",
                        width: "100%",
                    }}
                >
                    <div style={{ color: "#b4b4b8", display: "flex", fontSize: 30, letterSpacing: 4 }}>
                        {normalizeLabel(content.type).toUpperCase()} SUMMARY
                    </div>
                    <div
                        style={{
                            background:
                                "linear-gradient(180deg, rgba(250,250,250,0.16), rgba(250,250,250,0.04))",
                            border: shareCardStyle.coverBorder,
                            borderRadius: 32,
                            boxShadow: "0 40px 100px rgba(0, 0, 0, 0.55)",
                            display: "flex",
                            height: 810,
                            flexShrink: 0,
                            marginTop: 42,
                            overflow: "hidden",
                            width: 540,
                        }}
                    >
                        {hasCover ? (
                            // eslint-disable-next-line @next/next/no-img-element -- Satori OG image markup uses raw img elements, not next/image.
                            <img
                                alt=""
                                src={coverImageSrc!}
                                style={{
                                    height: "100%",
                                    objectFit: "cover",
                                    width: "100%",
                                }}
                            />
                        ) : (
                            buildCoverFallback(content.title, brandFont)
                        )}
                    </div>

                    <div
                        style={{
                            alignItems: "center",
                            display: "flex",
                            flexDirection: "column",
                            marginTop: 56,
                            textAlign: "center",
                            width: "100%",
                        }}
                    >
                        <div
                            style={{
                                color: "#fafafa",
                                display: "flex",
                                fontSize: storyTitleSize(title),
                                fontWeight: 700,
                                letterSpacing: 0,
                                lineHeight: 1.08,
                                maxWidth: 920,
                                textWrap: "balance",
                            }}
                        >
                            {title}
                        </div>
                        <div
                            style={{
                                color: "#c4c4c7",
                                display: "flex",
                                fontSize: 36,
                                lineHeight: 1.25,
                                marginTop: 28,
                            }}
                        >
                            {author}
                        </div>
                        {(category || readingMinutes) && (
                            <div
                                style={{
                                    color: "#aaaab0",
                                    display: "flex",
                                    fontSize: 30,
                                    lineHeight: 1.25,
                                    marginTop: 22,
                                }}
                            >
                                {category && <span>{category}</span>}
                                {category && readingMinutes && <span style={{ margin: "0 8px" }}>·</span>}
                                {readingMinutes && (
                                    <span style={{ color: shareCardStyle.gold, flexShrink: 0 }}>
                                        {`${readingMinutes} min read`}
                                    </span>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                <div
                    style={{
                        alignItems: "center",
                        display: "flex",
                        flexDirection: "column",
                        flexShrink: 0,
                        marginTop: "auto",
                        width: "100%",
                    }}
                >
                    {/* eslint-disable-next-line @next/next/no-img-element -- Satori embeds the local PNG directly. */}
                    <img alt={APP_NAME} src={logo} style={wordmark} />
                    <div
                        style={{
                            color: "#c4c4c7",
                            display: "flex",
                            fontSize: 30,
                            lineHeight: 1,
                            marginTop: 12,
                        }}
                    >
                        netflux.blog
                    </div>
                </div>
            </div>
        ),
        {
            width: STORY_IMAGE_WIDTH,
            height: STORY_IMAGE_HEIGHT,
            fonts,
        }
    );

    image.headers.set("Cache-Control", cacheControl);
    image.headers.set("Content-Disposition", `inline; filename="${content.id}-story.jpg"`);
    return encodeJpegImageResponse(image, STORY_IMAGE_JPEG_QUALITY);
}

export async function renderStoryImageJpeg(content: StoryImageContent) {
    const response = await createStoryImageJpegResponse(content);
    return Buffer.from(await response.arrayBuffer());
}
