import { Instrument_Serif } from "next/font/google";
import type { ContentItem } from "@/types/database";
import { LandingHeader, HeroSection } from "./landing/LandingHeroSections";
import { LandingDiscovery } from "./landing/LandingDiscovery";
import { LandingProductDemo } from "./landing/LandingProductDemo";
import { LandingCTA, LandingFooter } from "./landing/LandingFooter";
import { getCuratedCategories } from "./landing/landingCategories";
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
}

export function LandingPage({ featuredItems, categories, totalContentCount }: LandingPageProps) {
  return (
    <div className={`${headline.variable} ${styles.page}`}>
      <LandingHeader />
      <main>
        <HeroSection />
        {featuredItems.length > 0 && (
          <LandingDiscovery
            items={featuredItems}
            categories={getCuratedCategories(categories)}
            totalContentCount={totalContentCount}
          />
        )}
        <LandingProductDemo />
        <LandingCTA />
      </main>
      <LandingFooter />
    </div>
  );
}
