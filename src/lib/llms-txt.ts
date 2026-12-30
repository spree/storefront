import type {
  Category,
  CountryCode,
  CurrencyCode,
  LocaleCode,
  Policy,
  Store,
} from "@spree/sdk";
import { markdownUrl } from "@/lib/markdown/rewrites";
import { escapeLinkUrl, inlineText } from "@/lib/markdown/text";
import { stripHtml } from "@/lib/seo";
import { LISTING_PARAM_KEYS } from "@/lib/utils/listing-search-params";
import { PAGE_PARAM } from "@/lib/utils/pagination";

export interface LlmsTxtData {
  store: Pick<Store, "name" | "meta_description">;
  /**
   * The default market's home page, such as `https://shop.example/us/en`.
   * A path (`/us/en`) when no store URL is configured: the llms.txt format
   * resolves relative links against the file's own URL.
   */
  homeUrl: string;
  /** The store shows its catalog to signed-in customers only. */
  signInRequired?: boolean;
  /** Lists the marketplace's sellers page, as the sitemap does. */
  marketplace: boolean;
  categories: Array<Pick<Category, "name" | "permalink">>;
  policies: Array<Pick<Policy, "name" | "slug">>;
  /** The store's markets other than the default one this file covers. */
  otherMarkets: LlmsTxtMarket[];
  sitemapUrls: string[];
}

export interface LlmsTxtMarket {
  name: string;
  /** The market's home page, in its first country and default language. */
  homeUrl: string;
  /** ISO 3166 country codes, such as `DE`. */
  countries: CountryCode[];
  /** The storefront languages the market is served in, such as `de`. */
  locales: LocaleCode[];
  currency?: CurrencyCode | null;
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

function section(title: string, links: Link[], intro?: string): string[] {
  if (links.length === 0) return [];
  return [
    `## ${title}`,
    "",
    ...(intro ? [intro, ""] : []),
    ...links.map(
      ({ name, url, notes }) =>
        `- [${escapeLinkText(name)}](${escapeLinkUrl(url)})${notes ? `: ${notes}` : ""}`,
    ),
    "",
  ];
}

/** An ISO code with its English name, such as `Germany (de)`. */
function namedCode(code: string, type: "region" | "language"): string {
  let name: string | undefined;
  try {
    name = new Intl.DisplayNames(["en"], { type }).of(code);
  } catch {
    // Not a code Intl knows: the code alone.
  }
  const shown = code.toLowerCase();
  return name && name !== code ? `${name} (${shown})` : shown;
}

function marketNotes(market: LlmsTxtMarket): string {
  return inlineText(
    [
      market.countries.map((iso) => namedCode(iso, "region")).join(", "),
      market.locales.map((locale) => namedCode(locale, "language")).join(", "),
      market.currency ? `prices in ${market.currency}` : "",
    ]
      .filter(Boolean)
      .join("; "),
  );
}

/**
 * A storefront route outside country and language routing (app/mcp,
 * app/.well-known/ucp): the home page's address with `path` in place of its
 * country and language, so a store URL's own path is kept as in every other
 * link.
 */
function rootUrl(homeUrl: string, path: string): string {
  return homeUrl.replace(/\/[^/]+\/[^/]+$/, path);
}

/** How to read the catalog, and where it starts. */
function catalogLines({
  homeUrl,
  marketplace,
}: Pick<LlmsTxtData, "homeUrl" | "marketplace">): string[] {
  return [
    "Product, category, collection and policy pages and the product listing are also available as Markdown: add `.md` to the page's URL.",
    "",
    `Markdown listings show one page of products or collections at a time. Add \`?${PAGE_PARAM}=2\`, \`?${PAGE_PARAM}=3\` and so on for the next ones; each page links to the pages before and after it.`,
    "",
    ...section("Shop", [
      { name: "Home", url: homeUrl },
      { name: "All products", url: markdownUrl(`${homeUrl}/products`) },
      {
        name: "Search",
        url: `${markdownUrl(`${homeUrl}/products`)}?${LISTING_PARAM_KEYS.query}=`,
        notes: `add the search terms to the \`${LISTING_PARAM_KEYS.query}\` parameter`,
      },
      { name: "Collections", url: markdownUrl(`${homeUrl}/collections`) },
      ...(marketplace ? [{ name: "Sellers", url: `${homeUrl}/sellers` }] : []),
    ]),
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
  // `/us/en` from `https://shop.example/us/en` or from `/us/en` itself.
  const homePath = new URL(homeUrl, "https://localhost").pathname;
  const summary = stripHtml(store.meta_description ?? "")
    .replace(/\s+/g, " ")
    .trim();

  const lines = [
    `# ${store.name.replace(/\s+/g, " ").trim()}`,
    "",
    ...(summary ? [`> ${summary}`, ""] : []),
    ...(data.signInRequired
      ? [
          "This store shows its products and prices to signed-in customers only.",
          "",
          ...section("Account", [
            { name: "Sign in", url: `${homeUrl}/account` },
          ]),
        ]
      : catalogLines(data)),
    ...section("AI agents", [
      {
        name: "MCP server",
        url: rootUrl(homeUrl, "/mcp"),
        notes:
          "the store's Model Context Protocol endpoint for shopping agents; send JSON-RPC calls with POST",
      },
      {
        name: "UCP profile",
        url: rootUrl(homeUrl, "/.well-known/ucp"),
        notes:
          "the store's Universal Commerce Protocol profile, which names the MCP server and what it offers",
      },
    ]),
    ...section(
      "Categories",
      data.categories.map((category) => ({
        name: category.name,
        url: markdownUrl(`${homeUrl}/c/${category.permalink}`),
      })),
    ),
    ...section(
      "Policies",
      data.policies.map((policy) => ({
        name: policy.name,
        url: markdownUrl(`${homeUrl}/policies/${policy.slug}`),
      })),
    ),
    ...section(
      "Other markets",
      data.otherMarkets.map((market) => ({
        name: market.name,
        url: market.homeUrl,
        notes: marketNotes(market),
      })),
      `The links above are for \`${homePath}\`. The store also sells in these markets, each linked to its home page. To reach a page in one of them, put its country and language in place of \`${homePath}\`; a translated page can have another address, which that market's Markdown listings link to.`,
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
