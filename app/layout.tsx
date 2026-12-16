import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Inter, Outfit, Playfair_Display } from "next/font/google";
import "./globals.css";
import { APP_NAME } from "@/lib/brand";
import { QueryProvider } from "@/components/providers/query-provider";
import { AppToaster } from "@/components/providers/AppToaster";
import { PostHogPageviewTracker } from "@/components/providers/PostHogPageviewTracker";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import {
  buildOrganizationJsonLd,
  buildWebsiteJsonLd,
  buildWebsiteMetadata,
  HOME_TITLE,
  SITE_URL,
  serializeJsonLdGraph,
  SITE_DESCRIPTION,
} from "@/lib/seo";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  preload: false,
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
});

const showVercelTelemetry = process.env.NODE_ENV === "production";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  ...buildWebsiteMetadata({ title: HOME_TITLE, description: SITE_DESCRIPTION }),
  keywords: [
    "knowledge",
    "books",
    "podcasts",
    "articles",
    "videos",
    "sermons",
    "non-fiction",
    "structured summaries",
    "remember what you learn",
    "learning",
    "highlights",
    "knowledge management",
    APP_NAME.toLowerCase(),
  ],
  other: {
    "apple-mobile-web-app-capable": "yes",
    "apple-mobile-web-app-status-bar-style": "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const siteJsonLd = [buildOrganizationJsonLd(), buildWebsiteJsonLd()];

  return (
    <html
      lang="en"
      className={`dark ${inter.variable} ${outfit.variable} ${playfair.variable}`}
    >
      <body className="font-sans antialiased isolate">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLdGraph(siteJsonLd) }}
        />
        <QueryProvider>{children}</QueryProvider>
        <Suspense fallback={null}>
          <PostHogPageviewTracker />
        </Suspense>
        <AppToaster />
        {showVercelTelemetry ? <Analytics /> : null}
        {showVercelTelemetry ? <SpeedInsights /> : null}
      </body>
    </html>
  );
}
