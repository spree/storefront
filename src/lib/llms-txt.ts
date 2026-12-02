import type { Category, Policy, Store } from "@spree/sdk";
import { stripHtml } from "@/lib/seo";
import { LISTING_PARAM_KEYS } from "@/lib/utils/listing-search-params";

export interface LlmsTxtData {
  store: Pick<Store, "name" | "meta_description">;
  /**
   * The default market's home page, such as `https://shop.example/us/en`.
   * A path (`/us/en`) when no store URL is configured: the llms.txt format
   * resolves relative links against the file's own URL.
   */
  homeUrl: string;
  /** Lists the marketplace's sellers page, as the sitemap does. */
  marketplace: boolean;
  categories: Array<Pick<Category, "name" | "permalink">>;
  policies: Array<Pick<Policy, "name" | "slug">>;
  sitemapUrls: string[];
}

interface Link {
  name: string;
  url: string;
  notes?: string;
}

/** Keep store-provided names from breaking the Markdown link syntax. */
function escapeLinkText(text: string): string {
  return text
    .replace(/[\\[\]]/g, "\\$&")
    .replace(/\s+/g, " ")
    .trim();
}

/** Percent-encode the characters that would end a Markdown link target. */
function escapeLinkUrl(url: string): string {
  return url.replace(
    /[ \t\r\n()<>]/g,
    (char) =>
      `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`,
  );
}

function section(title: string, links: Link[]): string[] {
  if (links.length === 0) return [];
  return [
    `## ${title}`,
    "",
    ...links.map(
      ({ name, url, notes }) =>
        `- [${escapeLinkText(name)}](${escapeLinkUrl(url)})${notes ? `: ${notes}` : ""}`,
    ),
    "",
  ];
}

/**
 * The store's `/llms.txt` (https://llmstxt.org): its name, its own SEO
 * description, and links to the pages an agent needs to answer questions
 * about the catalog. Only the name is required, so a store whose API is
 * unreachable still gets a valid file.
 */
export function buildLlmsTxt(data: LlmsTxtData): string {
  const { store, homeUrl } = data;
  const summary = stripHtml(store.meta_description ?? "")
    .replace(/\s+/g, " ")
    .trim();

  const lines = [
    `# ${store.name.replace(/\s+/g, " ").trim()}`,
    "",
    ...(summary ? [`> ${summary}`, ""] : []),
    ...section("Shop", [
      { name: "Home", url: homeUrl },
      { name: "All products", url: `${homeUrl}/products` },
      {
        name: "Search",
        url: `${homeUrl}/products?${LISTING_PARAM_KEYS.query}=`,
        notes: `add the search terms to the \`${LISTING_PARAM_KEYS.query}\` parameter`,
      },
      { name: "Collections", url: `${homeUrl}/collections` },
      ...(data.marketplace
        ? [{ name: "Sellers", url: `${homeUrl}/sellers` }]
        : []),
    ]),
    ...section(
      "Categories",
      data.categories.map((category) => ({
        name: category.name,
        url: `${homeUrl}/c/${category.permalink}`,
      })),
    ),
    ...section(
      "Policies",
      data.policies.map((policy) => ({
        name: policy.name,
        url: `${homeUrl}/policies/${policy.slug}`,
      })),
    ),
    ...section(
      "Sitemaps",
      data.sitemapUrls.map((url, index, urls) => ({
        name: urls.length > 1 ? `Sitemap, part ${index + 1}` : "Sitemap",
        url,
      })),
    ),
  ];

  return `${lines.join("\n").trimEnd()}\n`;
}
