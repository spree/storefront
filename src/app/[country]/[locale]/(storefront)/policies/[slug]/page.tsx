import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { routeParams } from "@/i18n/route-params";
import { storeApiOptions } from "@/lib/codes";
import { cachedGetPolicy, getPolicy } from "@/lib/data/policies";
import { getStore } from "@/lib/data/store";
import { markdownUrl } from "@/lib/markdown/rewrites";
import {
  buildLocalizedAlternates,
  localizedPageUrl,
  translationFingerprint,
} from "@/lib/metadata/alternates";
import { getStoreUrl } from "@/lib/store";

interface PolicyPageProps {
  params: Promise<{
    country: string;
    locale: string;
    slug: string;
  }>;
}

export async function generateMetadata({
  params,
}: PolicyPageProps): Promise<Metadata> {
  const { country, locale, slug } = routeParams(await params);
  const [policy, store] = await Promise.all([
    getPolicy(slug, storeApiOptions({ country, locale })),
    getStore(locale),
  ]);

  if (!policy) {
    const t = await getTranslations({
      locale: locale as Locale,
      namespace: "policies",
    });
    return {
      title: t("policyNotFound"),
      description: t("noContent"),
    };
  }

  const description = `${policy.name} — ${store.name}`;
  const storeUrl = getStoreUrl();
  const localizedAlternates = storeUrl
    ? await buildLocalizedAlternates({
        storeUrl,
        country,
        locale,
        path: `/policies/${policy.slug}`,
        currentResourceFingerprint: policyTranslationFingerprint(policy),
        // A guest who switches the language follows these to the translation.
        openToGuests: true,
        resolvePath: async (target) => {
          const localizedPolicy = await cachedGetPolicy(
            policy.id,
            storeApiOptions(target),
          );
          return localizedPolicy
            ? {
                path: `/policies/${localizedPolicy.slug}`,
                fingerprint: policyTranslationFingerprint(localizedPolicy),
              }
            : undefined;
        },
      })
    : undefined;

  return {
    title: policy.name,
    description,
    ...(localizedAlternates && storeUrl
      ? {
          alternates: {
            canonical: localizedAlternates.canonical,
            languages: localizedAlternates.languages,
            types: {
              "text/markdown": markdownUrl(
                localizedPageUrl(
                  storeUrl,
                  country,
                  locale,
                  `/policies/${policy.slug}`,
                ),
              ),
            },
          },
        }
      : {}),
    openGraph: {
      title: policy.name,
      description,
      ...(localizedAlternates ? { url: localizedAlternates.canonical } : {}),
    },
  };
}

export default async function PolicyPage({
  params,
}: PolicyPageProps): Promise<React.JSX.Element> {
  const { country, slug, locale } = routeParams(await params);
  const [policy, t] = await Promise.all([
    getPolicy(slug, storeApiOptions({ country, locale })),
    getTranslations({ locale: locale as Locale, namespace: "policies" }),
  ]);

  if (!policy) {
    notFound();
  }

  return (
    <>
      <header className="mx-auto w-full max-w-7xl px-5 py-16 md:px-8 md:py-24">
        <p className="text-[0.8125rem] leading-4 font-normal uppercase text-muted-foreground">
          {t("eyebrow")}
        </p>
        <h1 className="mt-6 text-display break-words text-foreground">
          {policy.name}
        </h1>
      </header>
      <section className="mx-auto w-full max-w-7xl px-5 pb-16 md:px-8 md:pb-24">
        <div className="max-w-3xl border-t border-border pt-8">
          {policy.body_html ? (
            <div
              className="prose max-w-none text-body font-light text-muted-foreground"
              dangerouslySetInnerHTML={{ __html: policy.body_html }}
            />
          ) : policy.body ? (
            <div className="prose max-w-none text-body font-light whitespace-pre-wrap text-muted-foreground">
              {policy.body}
            </div>
          ) : (
            <p className="text-body font-light text-muted-foreground">
              {t("noContent")}
            </p>
          )}
        </div>
      </section>
    </>
  );
}

function policyTranslationFingerprint(policy: {
  name: string;
  slug: string;
  body: string | null;
  body_html: string | null;
}): string {
  return translationFingerprint(
    policy.name,
    policy.slug,
    policy.body,
    policy.body_html,
  );
}
