import type { LocaleCode } from "@spree/sdk";
import { updateTag } from "next/cache";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getLocaleOptions } from "@/lib/spree";
import { latestSellerPages } from "@/lib/spree/seller-pages";
import { getStore } from "./store";

/**
 * Whether the store shows who sells each product: the seller directory and
 * profiles, their links and "Sold by". A merchant turns it on in Spree Admin →
 * Settings → Storefront & checkout. False when the store can't be read.
 *
 * Pass the page's language: it reads the store the page has already loaded.
 */
export async function showsSellers(locale?: LocaleCode): Promise<boolean> {
  return (await getStore(locale)).seller_pages;
}

/**
 * Answers a seller page with a 404 when the store doesn't show sellers.
 *
 * A "no" is never prerendered: it may come from before the merchant turned the
 * setting on, or from a store that could not be read. It is checked again for
 * each request, against the answer the proxy goes by.
 */
export async function requireSellerPages(locale?: LocaleCode): Promise<void> {
  if (await showsSellers(locale)) return;
  await connection();
  if (!(await latestSellerPages())) notFound();
}

/**
 * Follows a merchant who turned the seller pages on or off, within about a
 * minute, also when Spree sends the storefront no webhooks. Like
 * `applyStorefrontAccessChange`, it needs a Server Action. True when it
 * cleared the cached store, and the page on screen is out of date.
 */
export async function applySellerPagesChange(): Promise<boolean> {
  const { locale } = await getLocaleOptions();
  const [store, latest] = await Promise.all([
    getStore(locale),
    latestSellerPages(),
  ]);
  // No id: the store could not be read, which is no answer to compare.
  if (!store.id || latest === null || latest === store.seller_pages) {
    return false;
  }
  // The cached answer can be the newer one. Keep it, too, when Spree can't be
  // asked: there would be nothing to replace it with.
  const confirmed = await latestSellerPages({ fresh: true });
  if (confirmed === null || confirmed === store.seller_pages) return false;
  updateTag("store");
  return true;
}
