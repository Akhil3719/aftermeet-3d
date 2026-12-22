import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    "https://aftermeet-egzo.netlify.app";

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/pricing", "/contact"],
        disallow: ["/api/", "/admin"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
