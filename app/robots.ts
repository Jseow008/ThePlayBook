import { MetadataRoute } from "next";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.netflux.blog";

export default function robots(): MetadataRoute.Robots {
    return {
        rules: [
            {
                userAgent: "*",
                // Allow the public share card, but keep nested routes such as /<id>/story excluded.
                allow: ["/", "/api/og/content/"],
                disallow: ["/admin", "/admin-login", "/api/", "/api/og/content/*/", "/auth/"],
            },
        ],
        sitemap: `${siteUrl}/sitemap.xml`,
    };
}
