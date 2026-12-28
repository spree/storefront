import type { LocaleCode, Market, Store } from "@spree/sdk";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { notFound, redirect, unstable_rethrow } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { Suspense } from "react";
import "../../globals.css";
import { AgentBridge } from "@/components/agent/AgentBridge";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { CookieConsent } from "@/components/consent/CookieConsent";
import { DocumentShell } from "@/components/layout/DocumentShell";
import { JsonLd } from "@/components/seo/JsonLd";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/contexts/AuthContext";
import { CartProvider } from "@/contexts/CartContext";
import { StoreProvider } from "@/contexts/StoreContext";
import { WishlistProvider } from "@/contexts/WishlistContext";
import {
  DEFAULT_LOCALE,
  loadMessages,
  resolveSupportedLocale,
} from "@/i18n/locales";
import {
  findMarketForCountry,
  getDefaultMarketLocaleTarget,
  getMarketDefaultLocale,
  isLocaleEnabledForMarket,
  withRoutableLocales,
} from "@/i18n/markets";
import { routeParams } from "@/i18n/route-params";
import {
  buildLocalizedRedirectPath,
  REQUEST_PATHNAME_HEADER,
  REQUEST_SEARCH_HEADER,
} from "@/i18n/routing";
import { type RouteCountry, toRouteCountry } from "@/lib/codes";
import { getStorefrontMarkets } from "@/lib/data/markets";
import { getStore } from "@/lib/data/store";
import { generateStoreMetadata } from "@/lib/metadata/store";
import { storeViewport } from "@/lib/metadata/viewport";
import { buildOrganizationJsonLd } from "@/lib/seo";
import { getDefaultCountry, getDefaultLocale } from "@/lib/store";

interface CountryLocaleLayoutProps {
  children: React.ReactNode;
  params: Promise<{
    country: string;
    locale: string;
  }>;
}

async function redirectToLocalizedRoute(
  country: RouteCountry,
  locale: LocaleCode,
): Promise<never> {
  const requestHeaders = await headers();
  redirect(
    buildLocalizedRedirectPath({
      country,
      locale,
      pathname: requestHeaders.get(REQUEST_PATHNAME_HEADER),
      search: requestHeaders.get(REQUEST_SEARCH_HEADER),
    }),
  );
}

/**
 * Root layouts with dynamic segments must provide their required build-time
 * params. Prebuild only the configured default route so every nested page is
 * not multiplied by the full Market list. Other valid routes render on demand.
 */
export function generateStaticParams() {
  return [
    {
      country: getDefaultCountry(),
      locale: resolveSupportedLocale(getDefaultLocale()) ?? DEFAULT_LOCALE,
    },
  ];
}

export const viewport: Viewport = storeViewport;

export async function generateMetadata({
  params,
}: CountryLocaleLayoutProps): Promise<Metadata> {
  const { locale } = routeParams(await params);
  return generateStoreMetadata({ locale });
}

/**
 * Market resolution can read request headers when it needs to preserve the
 * current path during a fallback redirect. Keep the whole route decision
 * behind one boundary so Cache Components never prerender an unvalidated
 * Market context or treat that request data as a blocking route error.
 */
export default function CountryLocaleLayout(props: CountryLocaleLayoutProps) {
  return (
    <Suspense fallback={null}>
      <CountryLocaleLayoutContent {...props} />
    </Suspense>
  );
}

export async function CountryLocaleLayoutContent({
  children,
  params,
}: CountryLocaleLayoutProps) {
  const { country: rawCountry, locale } = await params;

  const requestedLocale = resolveSupportedLocale(locale);
  if (!requestedLocale) notFound();
  // The middleware redirects a segment that is no country code; one that
  // reaches the layout anyway is treated like a country no Market serves.
  const requestedCountry = toRouteCountry(rawCountry);
  const country = requestedCountry ?? getDefaultCountry();

  // Fetch Market configuration through a known-valid storefront context. The
  // requested country/locale pair has not been validated yet; forwarding it to
  // the Store API can fail before we get the Market data needed to redirect an
  // unsupported pair (for example /pl/pl when Poland's Market supports de).
  const [markets, store] = await Promise.all([
    getStorefrontMarkets()
      .then((res) => res.data)
      .catch((error) => {
        unstable_rethrow(error);
        return null;
      }),
    getStore(requestedLocale),
  ]);

  const renderStorefront = async (
    availableMarkets: NonNullable<typeof markets>,
  ) => {
    const messages = await loadMessages(requestedLocale);

    return (
      <DocumentShell locale={requestedLocale}>
        <CountryLocaleProviders
          country={country}
          locale={requestedLocale}
          markets={availableMarkets}
          messages={messages}
          store={store}
        >
          {children}
        </CountryLocaleProviders>
      </DocumentShell>
    );
  };

  // Let route-level data handling surface an API outage instead of redirecting
  // the request back to itself. Static storefront locale validation still runs.
  if (markets === null) {
    return renderStorefront([]);
  }

  // Validate that the URL country belongs to an available market.
  // If not, redirect server-side to avoid SSR with wrong prices.
  const currentMarket =
    requestedCountry && findMarketForCountry(markets, requestedCountry);

  if (!currentMarket) {
    const defaultTarget = getDefaultMarketLocaleTarget(markets);
    const fallbackCountry = defaultTarget?.country ?? getDefaultCountry();
    const fallbackLocale =
      defaultTarget?.locale ??
      resolveSupportedLocale(getDefaultLocale()) ??
      DEFAULT_LOCALE;

    // A successful but unusable Markets response may only resolve to the route
    // already being handled. Render through the outage-safe path instead of
    // creating an infinite redirect loop.
    if (
      fallbackCountry === requestedCountry &&
      fallbackLocale === requestedLocale
    ) {
      return renderStorefront([]);
    }

    return redirectToLocalizedRoute(fallbackCountry, fallbackLocale);
  }

  // A globally available bundle is not necessarily enabled for every Market.
  // Redirect to a renderable locale instead of letting an automatically
  // negotiated country/locale combination become a storefront 404.
  if (!isLocaleEnabledForMarket(currentMarket, requestedLocale)) {
    const fallbackLocale = getMarketDefaultLocale(currentMarket);
    if (!fallbackLocale) notFound();
    return redirectToLocalizedRoute(country, fallbackLocale);
  }

  return renderStorefront(markets);
}

interface CountryLocaleProvidersProps {
  children: React.ReactNode;
  country: RouteCountry;
  locale: Locale;
  markets: Market[];
  messages: IntlMessages;
  store: Store;
}

export function CountryLocaleProviders({
  children,
  country,
  locale,
  markets,
  messages,
  store,
}: CountryLocaleProvidersProps) {
  return (
    <NextIntlClientProvider messages={messages} locale={locale}>
      <StoreProvider
        initialCountry={country}
        initialLocale={locale}
        initialMarkets={markets.map(withRoutableLocales)}
        storeName={store.name}
        storeLogoUrl={store.logo_url}
        companyRegistration={store.company_registration}
        supportEmail={store.customer_support_email}
      >
        <AuthProvider>
          <CartProvider>
            <WishlistProvider>
              <JsonLd data={buildOrganizationJsonLd(store)} />
              <CookieConsent country={country} locale={locale} />
              {children}
              <CartDrawer />
              {/* Clear of the cookie banner; see globals.css. */}
              <Toaster
                offset={{ bottom: "calc(24px + var(--toast-lift, 0px))" }}
                mobileOffset={{ bottom: "calc(16px + var(--toast-lift, 0px))" }}
              />
              <AgentBridge />
            </WishlistProvider>
          </CartProvider>
        </AuthProvider>
      </StoreProvider>
    </NextIntlClientProvider>
  );
}
