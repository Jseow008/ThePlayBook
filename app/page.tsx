import type { Metadata } from "next";
import { demo } from "@/components/ui/landing/landingDemoContent";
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

const LANDING_SELECT =
  "id, type, title, author, cover_image_url, hero_image_url, category, duration_seconds, audio_url, created_at, published_at, is_featured";

export default async function LandingPageRoute() {
  const landingContent = await LandingPageData();

  return landingContent;
}

async function LandingPageData() {
  const publicSupabase = createPublicServerClient();

  const { start, end } = landingPublicationWindow();
  const [{ data: popularItems }, { data: categoryStats }, { count: totalContent }, { count: recentCount }, shows, { data: demoSource }] =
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
      podcastShows(publicSupabase),
      publicSupabase.from("content_item")
        .select("title, cover_image_url")
        .eq("id", demo.contentId)
        .eq("status", "verified")
        .is("deleted_at", null)
        .maybeSingle(),
    ]);

  return (
    <LandingPage
      featuredItems={(popularItems || []) as ContentItem[]}
      categories={(categoryStats as { category: string; count: number }[] | null) || []}
      totalContentCount={totalContent || 0}
      recentCount={recentCount}
      shows={shows}
      demoSource={demoSource}
    />
  );
}

// Fetch only public credits during page regeneration, never episode bodies.
async function podcastShows(client: ReturnType<typeof createPublicServerClient>) {
  const hosts = new Set<string>();
  const size = 1000;
  for (let offset = 0; ; offset += size) {
    const { data } = await client.from("content_item")
      .select("author")
      .eq("type", "podcast")
      .eq("status", "verified")
      .is("deleted_at", null)
      .order("id")
      .range(offset, offset + size - 1);
    for (const row of data ?? []) if (row.author) hosts.add(creditedHost(row.author));
    if (!data || data.length < size || trackedShows.every(show => hosts.has(show.host.toLowerCase()))) break;
  }
  return trackedShows.filter(show => hosts.has(show.host.toLowerCase()));
}
