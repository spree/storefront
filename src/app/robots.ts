import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { BUSINESS_REGISTRATION_PATH } from "@/lib/companies";
import { getStoreUrl } from "@/lib/store";
import { countSitemaps } from "./sitemap";

/** Any later page of a Markdown listing, such as `/us/en/c/men.md?page=2`. */
const MARKDOWN_PAGINATION_RULE = "/*.md?*page=*";

export default async function robots(): Promise<MetadataRoute.Robots> {
  "use cache";
  const baseUrl = (getStoreUrl() || "").replace(/\/$/, "") || undefined;
  let sitemaps: Array<{ id: number }>;
  try {
    sitemaps = await countSitemaps();
    // Regenerated in the background every hour, so the sitemap index follows
    // catalog growth without freezing the chunk list at deployment time, and
    // crawlers get robots.txt from the CDN instead of a function each time.
    cacheLife("hours");
  } catch {
    // The Store API is down (or unreachable during the build): list the
    // first chunk, and keep that answer only for minutes, not for an hour.
    sitemaps = [{ id: 0 }];
    cacheLife("minutes");
  }

  return {
    rules: [
      {
        userAgent: "*",
        // The page a store sends to buyers is the one in the account that
        // search engines may list.
        //
        // Google, Bing and RFC 9309 apply the longest matching rule, so
        // `/*.md?*page=*` outranks `/*?*page=*` and the pages of a Markdown
        // listing stay open to agents, while HTML listings stay closed.
        allow: [
          "/",
          MARKDOWN_PAGINATION_RULE,
          `/*${BUSINESS_REGISTRATION_PATH}`,
        ],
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
