import "./globals.css";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import StorefrontLayout from "@/app/[country]/[locale]/(storefront)/layout";
import { CountryLocaleProviders } from "@/app/[country]/[locale]/layout";
import { DocumentShell } from "@/components/layout/DocumentShell";
import { NotFoundContent } from "@/components/layout/NotFoundContent";
import {
  DEFAULT_LOCALE,
  loadMessages,
  resolveSupportedLocale,
} from "@/i18n/locales";
import { findMarketForCountry } from "@/i18n/markets";
import { REQUEST_PATHNAME_HEADER } from "@/i18n/routing";
import { toRouteCountry } from "@/lib/codes";
import { getStorefrontMarkets } from "@/lib/data/markets";
import { getStore } from "@/lib/data/store";
import { isCatalogClosedToVisitor } from "@/lib/data/storefront-access";
import { storeViewport } from "@/lib/metadata/viewport";
import { getDefaultCountry, getDefaultLocale } from "@/lib/store";

/**
 * Served with a real 404 status for unmatched URLs and for products,
 * categories and policies the proxy found missing (see src/proxy.ts). Next.js
 * sets that status before rendering, which a page inside the streaming
 * [country]/[locale] layout cannot do, so this page renders the storefront
 * chrome itself. The country and language come from the original URL, which
 * the proxy forwards in a request header.
 */
async function getRequestContext() {
  const pathname = (await headers()).get(REQUEST_PATHNAME_HEADER) ?? "";
  const [, requestedCountry, requestedLocale] = pathname.split("/");
  const markets = await getStorefrontMarkets()
    .then((res) => res.data)
    .catch(() => []);
  const requested = toRouteCountry(requestedCountry);
  const country =
    requested && findMarketForCountry(markets, requested)
      ? requested
      : getDefaultCountry();
  const locale =
    resolveSupportedLocale(requestedLocale) ??
    resolveSupportedLocale(getDefaultLocale()) ??
    DEFAULT_LOCALE;

  return { country, locale, markets };
}

export const viewport: Viewport = storeViewport;

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getRequestContext();
  const [t, store] = await Promise.all([
    getTranslations({ locale, namespace: "notFound" }),
    getStore(locale),
  ]);
  return {
    title: `${t("title")} | ${store.name}`,
    description: t("description"),
  };
}

export default function GlobalNotFound(): React.JSX.Element {
  return (
    <Suspense fallback={null}>
      <NotFoundDocument />
    </Suspense>
  );
}

async function NotFoundDocument(): Promise<React.JSX.Element> {
  const { country, locale, markets } = await getRequestContext();
  const [messages, store, catalogClosed] = await Promise.all([
    loadMessages(locale),
    getStore(locale),
    isCatalogClosedToVisitor(),
  ]);
  const basePath = `/${country}/${locale}`;

  return (
    <DocumentShell locale={locale}>
      <CountryLocaleProviders
        country={country}
        locale={locale}
        markets={markets}
        messages={messages}
        store={store}
      >
        <StorefrontLayout params={Promise.resolve({ country, locale })}>
          <NotFoundContent basePath={basePath} browsable={!catalogClosed} />
        </StorefrontLayout>
      </CountryLocaleProviders>
    </DocumentShell>
  );
}
