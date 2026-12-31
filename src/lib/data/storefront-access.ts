import { cacheLife, cacheTag, updateTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { getClient, getLiveAccessToken } from "@/lib/spree";
import { latestStorefrontAccess } from "@/lib/spree/storefront-access";

/** The setting, and what Spree answers differently once it changes. */
const ACCESS_TAGS = [
  "channel",
  "products",
  "product-filters",
  "categories",
  "category",
  "collections",
  "sellers",
  "sitemap",
];

async function cachedStorefrontAccess(): Promise<string> {
  "use cache: remote";
  // As long as the store's settings, because every page's header asks.
  // `applyStorefrontAccessChange` clears it when a merchant changes the
  // channel, for which Spree sends no webhook.
  cacheLife("hours");
  // The channel can inherit its access from the store.
  cacheTag("channel", "store");
  return (await getClient().channel.get()).storefront_access;
}

/**
 * Whether the store shows its catalog to signed-in customers only: its
 * channel's storefront access is "Login required". The proxy sends guests to
 * the sign-in page; what is asked here is how to read the catalog and what to
 * leave off the pages guests can open. When Spree can't be asked the store
 * counts as open: Spree itself refuses the catalog to guests either way.
 */
export const isSignInRequired = cache(async (): Promise<boolean> => {
  try {
    return (await cachedStorefrontAccess()) === "login_required";
  } catch (error) {
    unstable_rethrow(error);
    console.error("Failed to read the channel's storefront access", error);
    return false;
  }
});

/**
 * The customer JWT for a read that is the same for everyone, such as the
 * categories. Only a store that requires sign-in needs it. Elsewhere it is
 * undefined without reading a cookie, so that everyone shares one cache entry
 * and pages can be prerendered.
 */
export async function getSharedReadToken(): Promise<string | undefined> {
  return (await isSignInRequired()) ? getLiveAccessToken() : undefined;
}

/** Whether this visitor has to sign in before the store shows its catalog. */
export async function isCatalogClosedToVisitor(): Promise<boolean> {
  return (await isSignInRequired()) && !(await getLiveAccessToken());
}

/**
 * Follows a merchant who changed who may browse the store or see its prices.
 * Clears the cached setting and everything guests were shown under it, so that
 * pages follow within about a minute. The session check every page
 * makes calls it, because only a Server Action can clear a cache. True when it
 * did, and the page on screen is out of date.
 */
export async function applyStorefrontAccessChange(): Promise<boolean> {
  let cached: string;
  try {
    cached = await cachedStorefrontAccess();
  } catch (error) {
    unstable_rethrow(error);
    return false;
  }
  const latest = await latestStorefrontAccess();
  if (latest === null || latest === cached) return false;
  // The cached answer can be the newer one. Keep it, too, when Spree can't be
  // asked: there would be nothing to replace it with.
  const confirmed = await latestStorefrontAccess({ fresh: true });
  if (confirmed === null || confirmed === cached) return false;
  for (const tag of ACCESS_TAGS) updateTag(tag);
  return true;
}
