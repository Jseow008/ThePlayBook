import { Instrument_Serif } from "next/font/google";
import type { ContentItem } from "@/types/database";
import { LandingHeader, HeroSection } from "./landing/LandingHeroSections";
import { LandingDiscovery } from "./landing/LandingDiscovery";
import { LandingAuthors, type BookAuthor } from "./landing/LandingAuthors";
import { LandingPodcasts } from "./landing/LandingPodcasts";
import type { PodcastShow } from "@/lib/landing-podcasts";
import type { DemoSource } from "./landing/landingDemoContent";
import { LandingProductDemo } from "./landing/LandingProductDemo";
import { LandingCTA, LandingFooter } from "./landing/LandingFooter";
import { getCuratedCategories } from "./landing/landingCategories";
import { LandingSections } from "./landing/LandingSections";
import styles from "./landing/LandingPage.module.css";

const headline = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-landing-hero",
  display: "swap",
});

interface LandingPageProps {
  featuredItems: ContentItem[];
  categories: { category: string; count: number }[];
  totalContentCount: number;
  recentCount?: number | null;
  sampleCovers?: string[];
  demoSource?: DemoSource | null;
  shows?: PodcastShow[];
  authors?: BookAuthor[];
}

export function LandingPage({ featuredItems, categories, totalContentCount, recentCount, demoSource, sampleCovers, shows = [], authors = [] }: LandingPageProps) {
  const hasLibrary = featuredItems.length > 0 || shows.length > 0 || authors.length > 0;
  return (
    <div className={`${headline.variable} ${styles.page}`}>
      <LandingHeader />
      <LandingSections>
        <HeroSection hasLibrary={hasLibrary} />
        {hasLibrary && (
          <section id="featured-reads" className={`${styles.wrap} ${styles.discovery}`} aria-label="Explore the library">
            {featuredItems.length > 0 && (
              <LandingDiscovery
                items={featuredItems}
                categories={getCuratedCategories(categories)}
                totalContentCount={totalContentCount}
                recentCount={recentCount}
              />
            )}
            {shows.length > 0 && <LandingPodcasts shows={shows} standalone={!featuredItems.length} />}
            {authors.length > 0 && <LandingAuthors authors={authors} standalone={!featuredItems.length} />}
          </section>
        )}
        <LandingProductDemo source={demoSource} sampleCovers={sampleCovers} />
        <LandingCTA />
      </LandingSections>
      <LandingFooter />
    </div>
  );
}
