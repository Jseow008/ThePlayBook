import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { buildWebsiteMetadata, HOME_TITLE, ROOT_OG_IMAGE, SITE_DESCRIPTION, SITE_URL } from "@/lib/seo";
import { pageTitle } from "@/lib/brand";
import manifest from "@/app/manifest";
import robots from "@/app/robots";

describe("public website metadata", () => {
    it("keeps the homepage title identical in the browser, Open Graph and X", () => {
        const title = "Netflux | Book, podcast and video summaries";
        const metadata = buildWebsiteMetadata({ title: HOME_TITLE, path: "/", description: SITE_DESCRIPTION });
        expect(metadata.title).toBe(title);
        expect(metadata.alternates?.canonical).toBe(`${SITE_URL}/`);
        const shared = {
            title,
            description: SITE_DESCRIPTION,
            images: [{
                url: `${SITE_URL}${ROOT_OG_IMAGE}`,
                width: 1200,
                height: 630,
                alt: expect.stringContaining("Key ideas in minutes."),
            }],
        };
        expect(metadata.openGraph).toMatchObject({ ...shared, type: "website", siteName: "Netflux" });
        expect(metadata.twitter).toMatchObject({ ...shared, card: "summary_large_image" });
        expect(metadata.twitter?.images).toEqual(metadata.openGraph?.images);
    });

    it("serves a website preview asset matching the advertised dimensions", async () => {
        const image = await sharp(`public${ROOT_OG_IMAGE}`).metadata();
        expect(image).toMatchObject({ format: "jpeg", width: 1200, height: 630 });
    });

    it("limits the API crawl exception to summary cards and excludes nested routes", () => {
        expect(robots().rules).toEqual([{
            userAgent: "*",
            allow: ["/", "/api/og/content/"],
            disallow: expect.arrayContaining(["/admin", "/admin-login", "/api/", "/api/og/content/*/", "/auth/"]),
        }]);
    });

    it("gives a destination its own URL without imposing a global canonical", () => {
        const defaults = buildWebsiteMetadata({ title: HOME_TITLE, description: SITE_DESCRIPTION });
        expect(defaults.alternates).toBeUndefined();
        const about = buildWebsiteMetadata({ title: pageTitle("About"), path: "/about", description: "Why Netflux exists." });
        const url = `${SITE_URL}/about`;
        expect(about.alternates?.canonical).toBe(url);
        expect(about.openGraph).toMatchObject({ title: "About | Netflux", url, description: "Why Netflux exists." });
        expect(about.twitter).toMatchObject({ title: "About | Netflux", description: "Why Netflux exists." });
    });

    it("keeps the installed app name and description consistent", () => {
        expect(manifest()).toMatchObject({ name: "Netflux", short_name: "Netflux", description: SITE_DESCRIPTION });
    });
});
