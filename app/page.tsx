import { openingTitles } from "@/lib/landing-selection";
import type { Metadata } from "next";
import { demo } from "@/components/ui/landing/landingDemoContent";
import type { BookAuthor } from "@/components/ui/landing/LandingAuthors";
import { LandingPage } from "@/components/ui/LandingPage";
import { creditedHost, trackedShows } from "@/lib/landing-podcasts";
import { landingPublicationWindow } from "@/lib/landing-publications";
import { createPublicServerClient } from "@/lib/supabase/public-server";
import type { ContentItem } from "@/types/database";
import { APP_NAME } from "@/lib/brand";
import { ROOT_OG_IMAGE, ROOT_OG_IMAGE_ALT, SITE_DESCRIPTION, SITE_URL } from "@/lib/seo";

export const revalidate = 3600;

const SOCIAL_TITLE = "Read, listen and revisit your highlights";

export const metadata: Metadata = {
  title: `${APP_NAME} | ${SOCIAL_TITLE}`,
  description: SITE_DESCRIPTION,
  alternates: {
    canonical: SITE_URL,
  },
  openGraph: {
    title: SOCIAL_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    siteName: APP_NAME,
    images: [
      {
        url: ROOT_OG_IMAGE,
        width: 1200,
        height: 630,
        alt: ROOT_OG_IMAGE_ALT,
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: SOCIAL_TITLE,
    description: SITE_DESCRIPTION,
    images: [ROOT_OG_IMAGE],
  },
};

// Back to front: Deep Work, The Psychology of Money, Atomic Habits.
const sampleCoverIds = [
  "28c6aa43-256d-4afe-83b8-0291527f50eb",
  "60e079ff-e483-40da-8bec-254f5f788a35",
  demo.contentId,
];

const LANDING_SELECT =
  "id, type, title, author, cover_image_url, hero_image_url, category, duration_seconds, audio_url, created_at, published_at, is_featured";

export default async function LandingPageRoute() {
  const landingContent = await LandingPageData();

  return landingContent;
}

async function LandingPageData() {
  const publicSupabase = createPublicServerClient();

  const { start, end } = landingPublicationWindow();
  const [{ data: popularItems }, { data: categoryStats }, { count: totalContent }, { count: recentCount }, { shows, authors }, { data: demoBooks }] =
    await Promise.all([
      publicSupabase
        .from("content_item")
        .select(LANDING_SELECT)
        .eq("status", "verified")
        .is("deleted_at", null)
        .order("is_featured", { ascending: false })
        .order("published_at", { ascending: false })
        .limit(16),
      publicSupabase.rpc("get_category_stats"),
      publicSupabase
        .from("content_item")
        .select("id", { count: "exact", head: true })
        .eq("status", "verified")
        .is("deleted_at", null),
      publicSupabase
        .from("content_item")
        .select("id", { count: "exact", head: true })
        .eq("status", "verified")
        .gte("published_at", start)
        .lte("published_at", end)
        .is("deleted_at", null),
      libraryCredits(publicSupabase),
      publicSupabase.from("content_item")
        .select(LANDING_SELECT)
        .eq("status", "verified")
        .is("deleted_at", null)
        .in("id", [...sampleCoverIds, ...openingTitles]),
    ]);

  const opening = openingTitles.flatMap(id => demoBooks?.filter(item => item.id === id) ?? []);
  const demoSource = demoBooks?.find(book => book.id === demo.contentId);
  const sampleCovers = sampleCoverIds.flatMap(id => {
    const url = demoBooks?.find(book => book.id === id)?.cover_image_url;
    return url ? [url] : [];
  });

  return (
    <LandingPage
      featuredItems={[...opening, ...(popularItems ?? []).filter(item => !opening.some(pick => pick.id === item.id))] as ContentItem[]}
      categories={(categoryStats as { category: string; count: number }[] | null) || []}
      totalContentCount={totalContent || 0}
      recentCount={recentCount}
      shows={shows}
      authors={authors}
      demoSource={demoSource && { title: demoSource.title, cover_image_url: demoSource.cover_image_url }}
      sampleCovers={sampleCovers}
    />
  );
}

// Group public book titles during regeneration so opening an author needs no request.
async function libraryCredits(client: ReturnType<typeof createPublicServerClient>) {
  const hosts = new Set<string>();
  const books = new Map<string, BookAuthor>();
  const size = 1000;
  for (let offset = 0; ; offset += size) {
    const { data } = await client.from("content_item")
      .select("type, author, id, title")
      .in("type", ["book", "podcast"])
      .eq("status", "verified")
      .is("deleted_at", null)
      .order("id")
      .range(offset, offset + size - 1);
    for (const row of data ?? []) {
      const credit = row.author?.trim().replace(/\s+/g, " ");
      if (!credit) continue;
      if (row.type === "podcast") hosts.add(creditedHost(credit));
      if (row.type === "book" && row.title) {
        const key = credit.toLowerCase();
        const author: BookAuthor = books.get(key) ?? { name: credit, books: [] };
        author.books.push({ id: row.id, title: row.title });
        books.set(key, author);
      }
    }
    if (!data || data.length < size) break;
  }
  return {
    shows: trackedShows.filter(show => hosts.has(show.host.toLowerCase())),
    authors: [...books.values()].sort((a, b) => a.name.localeCompare(b.name, "en")),
  };
}
