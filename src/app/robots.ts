import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { getStoreUrl } from "@/lib/store";
import { generateSitemaps } from "./sitemap";

/** Any later page of a Markdown listing, such as `/us/en/c/men.md?page=2`. */
const MARKDOWN_PAGINATION_RULE = "/*.md?*page=*";

export default async function robots(): Promise<MetadataRoute.Robots> {
  "use cache";
  // Regenerated in the background every hour, so the sitemap index follows
  // catalog growth without freezing the chunk list at deployment time, and
  // crawlers get robots.txt from the CDN instead of a function each time.
  cacheLife("hours");
  const baseUrl = (getStoreUrl() || "").replace(/\/$/, "") || undefined;
  const sitemaps = await generateSitemaps();

  return {
    rules: [
      {
        userAgent: "meta-externalagent",
        disallow: ["/"],
      },
      {
        userAgent: "*",
        // Google, Bing and RFC 9309 apply the longest matching rule, so
        // `/*.md?*page=*` outranks `/*?*page=*` and the pages of a Markdown
        // listing stay open to agents, while HTML listings stay closed.
        allow: ["/", MARKDOWN_PAGINATION_RULE],
        disallow: [
          "/*/account",
          "/*/account/*",
          "/*/cart",
          "/*/checkout",
          "/*/checkout/*",
          "/*?*sort=*",
          "/*?*page=*",
          "/*?*filter*=*",
        ],
      },
    ],
    ...(baseUrl
      ? {
          sitemap: sitemaps.map((s) => `${baseUrl}/sitemap/${s.id}.xml`),
          host: baseUrl,
        }
      : {}),
  };
}
