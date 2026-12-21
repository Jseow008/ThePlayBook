import { Suspense } from "react";
import Link from "next/link";
import { getAnnotatedArchiveReader, getAnnotatedEarlierVersion } from "@/lib/server/annotated-reader";
import { getContentReplacement } from "@/lib/server/content-replacement";
import { ContentReplacementNotice } from "@/components/reader/ContentReplacementNotice";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import type { Metadata } from "next";
import { ReaderView } from "@/components/reader/ReaderView";
import { buildPublicContentDescription, buildPublicContentMetadata, getReadPageData } from "@/lib/server/public-content";
import { buildCanonicalReadPath, isCanonicalReadSlug } from "@/lib/content-paths";
import { getRequestId, logApiError } from "@/lib/server/api";
import { buildArticleJsonLd, buildBreadcrumbJsonLd, serializeJsonLdGraph } from "@/lib/seo";

interface PageProps {
    params: Promise<{ id: string; slug?: string[] }>;
    searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

// The public content loader caches published text; version access is per reader.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
    const [{ id, slug }, resolvedSearchParams] = await Promise.all([
        params,
        searchParams,
    ]);
    const content = await getReadPageData(id);
    if (!content) {
        const replacement = await getContentReplacement(id);
        return replacement ? { title: "Summary replaced", robots: { index: false, follow: true } } : {};
    }

    if (!isCanonicalReadSlug(slug, content.title)) {
        permanentRedirect(buildRedirectTarget(buildCanonicalReadPath(content.id, content.title), resolvedSearchParams));
    }

    return buildPublicContentMetadata(content, "read");
}

function buildRedirectTarget(
    canonicalPath: string,
    searchParams?: Record<string, string | string[] | undefined>
) {
    const params = new URLSearchParams();

    Object.entries(searchParams ?? {}).forEach(([key, value]) => {
        if (Array.isArray(value)) {
            value.forEach((entry) => params.append(key, entry));
            return;
        }

        if (value !== undefined) {
            params.set(key, value);
        }
    });

    const queryString = params.toString();
    return queryString ? `${canonicalPath}?${queryString}` : canonicalPath;
}

function VersionNotice({ href, original }: { href: string; original: boolean }) {
    return (
        <aside aria-label="Summary version" className="sticky top-0 z-20 mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border bg-card px-3 py-2 text-sm shadow-sm lg:top-2">
            <span>{original ? "You’re reading the version you annotated." : "You have notes or highlights on an earlier version."}</span>
            <Link prefetch={false} href={href} className="focus-ring font-medium text-primary underline underline-offset-4">
                {original ? "Open updated summary" : "Open annotated version"}
            </Link>
        </aside>
    );
}

async function EarlierVersionNotice({ contentId }: { contentId: string }) {
    const earlier = await getAnnotatedEarlierVersion(contentId).catch((error: unknown) => {
        logApiError({
            requestId: getRequestId(),
            route: "/read/[id]/[[...slug]]",
            message: "Could not load the annotated earlier version link",
            error,
        });
        return null;
    });
    return earlier
        ? <VersionNotice original={false} href={buildCanonicalReadPath(earlier.id, earlier.title)} />
        : null;
}

export default async function ReadPage({ params, searchParams }: PageProps) {
    const [{ id, slug }, resolvedSearchParams] = await Promise.all([
        params,
        searchParams,
    ]);
    const content = await getReadPageData(id);

    if (!content) {
        const archive = await getAnnotatedArchiveReader(id);
        if (archive) {
            const original = archive.content;
            if (!isCanonicalReadSlug(slug, original.title)) {
                redirect(buildRedirectTarget(buildCanonicalReadPath(id, original.title), resolvedSearchParams));
            }
            return (
                <ReaderView
                    content={original}
                    archiveVersionNotice={<VersionNotice original href={buildCanonicalReadPath(archive.replacement.id, archive.replacement.title)} />}
                />
            );
        }
        const replacement = await getContentReplacement(id);
        if (replacement) return <ContentReplacementNotice {...replacement} />;
        notFound();
    }

    if (!isCanonicalReadSlug(slug, content.title)) {
        permanentRedirect(buildRedirectTarget(buildCanonicalReadPath(content.id, content.title), resolvedSearchParams));
    }

    const readPath = buildCanonicalReadPath(content.id, content.title);
    const readJsonLd = [
        buildArticleJsonLd({
            id: content.id,
            title: content.title,
            author: content.author,
            description: buildPublicContentDescription(content),
            cover_image_url: content.cover_image_url,
            created_at: content.created_at,
            content_updated_at: content.content_updated_at,
        }),
        buildBreadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Browse", path: "/browse" },
            { name: content.title, path: readPath },
        ]),
    ];

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: serializeJsonLdGraph(readJsonLd) }}
            />
            <ReaderView
                content={content}
                earlierVersionNotice={
                    <Suspense key={content.id} fallback={null}>
                        <EarlierVersionNotice contentId={id} />
                    </Suspense>
                }
            />
        </>
    );
}
