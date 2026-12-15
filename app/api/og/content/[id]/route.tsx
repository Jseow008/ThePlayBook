import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";
import { rateLimitFailureResponse, strictPublicRateLimit } from "@/lib/server/rate-limit";
import {
    bufferImageResponse,
    buildCoverFallback,
    cacheControl,
    clampText,
    ContentIdSchema,
    fontPromise,
    getContent,
    getImageDataUrl,
    loadShareWordmark,
    normalizeLabel,
    shareCardStyle,
} from "./og-content-image-utils";

export const runtime = "nodejs";

interface RouteContext {
    params: Promise<{ id: string }>;
}

const size = { width: 1200, height: 630 };
const { background, gold } = shareCardStyle;
const wordmark = { width: 200, height: 60 };
const wordmarkPromise = loadShareWordmark(wordmark);

function buildMetadataParts(content: NonNullable<Awaited<ReturnType<typeof getContent>>>) {
    const type = normalizeLabel(content.type);
    const category = content.category && normalizeLabel(content.category);
    const readingMinutes = content.duration_seconds
        ? Math.max(1, Math.round(content.duration_seconds / 60))
        : null;
    return [
        type,
        category && category !== type ? category : null,
        readingMinutes ? `${readingMinutes} min read` : null,
    ].filter(Boolean);
}

export async function GET(request: NextRequest, context: RouteContext) {
    const rateLimitResult = await strictPublicRateLimit(request, {
        limit: 60,
        windowMs: 60_000,
        routeLabel: "content_og_image",
    });

    if (!rateLimitResult.success) {
        return rateLimitFailureResponse(rateLimitResult, "Too many image requests.");
    }

    const { id } = await context.params;
    const parsedId = ContentIdSchema.safeParse(id);

    if (!parsedId.success) {
        return new Response("Invalid content id", { status: 400 });
    }

    const content = await getContent(parsedId.data);

    if (!content) {
        return new Response("Content not found", { status: 404 });
    }

    const [fonts, logo] = await Promise.all([fontPromise, wordmarkPromise]);
    const uiFont = fonts.some((font) => font.name === "Inter") ? "Inter" : "sans-serif";
    const brandFont = fonts.some((font) => font.name === "Outfit") ? "Outfit" : uiFont;
    const title = clampText(content.title, 82);
    const author = content.author || APP_TAGLINE;
    const metadataParts = buildMetadataParts(content);
    const coverImageSrc = content.cover_image_url ? await getImageDataUrl(content.cover_image_url) : null;
    const hasCover = Boolean(coverImageSrc);
    const titleFontSize = title.length > 68 ? 50 : title.length > 44 ? 58 : 68;

    const image = new ImageResponse(
        (
            <div
                style={{
                    background,
                    color: "#fafafa",
                    display: "flex",
                    fontFamily: uiFont,
                    height: "100%",
                    overflow: "hidden",
                    padding: 60,
                    position: "relative",
                    width: "100%",
                }}
            >
                <div
                    style={{
                        display: "flex",
                        height: "100%",
                        width: "100%",
                    }}
                >
                    <div
                        style={{
                            background: "linear-gradient(180deg, rgba(250,250,250,0.08), rgba(250,250,250,0.02))",
                            border: shareCardStyle.coverBorder,
                            borderRadius: 28,
                            boxShadow: "0 38px 90px rgba(0, 0, 0, 0.5)",
                            display: "flex",
                            height: 510,
                            overflow: "hidden",
                            width: 340,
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
                            display: "flex",
                            flex: 1,
                            flexDirection: "column",
                            justifyContent: "space-between",
                            paddingLeft: 70,
                            paddingRight: 20,
                            paddingTop: 58,
                        }}
                    >
                        <div
                            style={{
                                display: "flex",
                                flexDirection: "column",
                                maxWidth: 640,
                            }}
                        >
                            <div
                                style={{
                                    color: "#fafafa",
                                    display: "flex",
                                    fontSize: titleFontSize,
                                    fontWeight: 700,
                                    letterSpacing: 0,
                                    lineHeight: 1.02,
                                    marginBottom: 24,
                                    maxHeight: 220,
                                    overflow: "hidden",
                                }}
                            >
                                {title}
                            </div>
                            <div
                                style={{
                                    color: "rgba(250, 250, 250, 0.68)",
                                    display: "flex",
                                    fontSize: 32,
                                    lineHeight: 1.24,
                                }}
                            >
                                {author}
                            </div>
                            <div
                                style={{
                                    color: "rgba(250, 250, 250, 0.55)",
                                    display: "flex",
                                    flexWrap: "wrap",
                                    fontSize: 25,
                                    lineHeight: 1.2,
                                    marginTop: 18,
                                }}
                            >
                                {metadataParts.map((part, index) => (
                                    <div key={index} style={{ display: "flex" }}>
                                        {index > 0 && <span style={{ color: gold, margin: "0 10px" }}>·</span>}
                                        <span style={index === 0 ? { color: gold } : undefined}>{part}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* eslint-disable-next-line @next/next/no-img-element -- Satori embeds the local PNG directly. */}
                        <img alt={APP_NAME} src={logo} style={{ ...wordmark, alignSelf: "flex-end" }} />
                    </div>
                </div>
            </div>
        ),
        {
            ...size,
            fonts,
        }
    );

    image.headers.set("Cache-Control", cacheControl);
    return bufferImageResponse(image);
}
