import { buildPolicyMarkdown } from "@spree/storefront/markdown";
import { storeApiOptions } from "@/lib/codes";
import { cachedGetPolicy } from "@/lib/data/policies";
import {
  markdownErrorResponse,
  markdownNotFound,
  markdownResponse,
  resolveMarkdownMarket,
} from "@/lib/markdown/response";

interface RouteContext {
  params: Promise<{ country: string; locale: string; slug: string }>;
}

/**
 * A policy page, such as returns or shipping, as Markdown, served at the
 * page's URL plus `.md` (see `MARKDOWN_REWRITES`).
 */
export async function GET(
  _request: Request,
  { params }: RouteContext,
): Promise<Response> {
  const { country, locale, slug } = await params;

  let market;
  let policy;
  try {
    market = await resolveMarkdownMarket(country, locale, [slug]);
    if (!market) return markdownNotFound("policy");
    // The page's own arguments, so both use one cache entry.
    policy = await cachedGetPolicy(slug, storeApiOptions(market));
    if (!policy) return markdownNotFound("policy");
  } catch (error) {
    return markdownErrorResponse(error, "policy");
  }

  const pageUrl = market.urlFor(`/policies/${policy.slug}`);
  return markdownResponse(buildPolicyMarkdown(policy, { pageUrl }), {
    canonicalUrl: pageUrl,
  });
}
