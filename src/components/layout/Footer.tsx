import type { Category } from "@spree/sdk";
import dynamic from "next/dynamic";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { CookieSettings } from "@/components/consent/CookieSettings";
import { CatalogOnly } from "@/components/layout/CatalogOnly";
import { chromeLinkClass } from "@/components/layout/link-styles";
import { NewsletterSignup } from "@/components/layout/NewsletterSignup";
import { IntentLink } from "@/components/navigation/IntentLink";
import { BUSINESS_REGISTRATION_PATH } from "@/lib/companies";
import type { PolicyLink } from "@/lib/data/policy-links";
import { getStore } from "@/lib/data/store";
import { CurrentYear } from "./CurrentYear";

// Demo-only: Remove for production.
const githubUrl = "https://github.com/spree/storefront";
const quickstartUrl =
  "https://spreecommerce.org/docs/developer/getting-started/quickstart";
const learnMoreUrl = "https://spreecommerce.org";

const LazyRegionPreferences = dynamic(
  () =>
    import("@/components/layout/RegionPreferences").then((mod) => ({
      default: mod.RegionPreferences,
    })),
  {
    loading: () => (
      <div
        aria-hidden="true"
        className="h-5 w-24 animate-pulse bg-muted motion-reduce:animate-none"
      />
    ),
  },
);

interface FooterLinkProps {
  href: string;
  children: ReactNode;
  external?: boolean;
  /** A catalog or policy page, whose content is worth fetching on hover. */
  catalog?: boolean;
}

function FooterLink({
  href,
  children,
  external = false,
  catalog = false,
}: FooterLinkProps) {
  if (external) {
    return (
      <Link
        href={href}
        className={chromeLinkClass}
        target="_blank"
        rel="noopener noreferrer"
      >
        {children}
      </Link>
    );
  }
  const InternalLink = catalog ? IntentLink : Link;
  return (
    <InternalLink href={href} className={chromeLinkClass}>
      {children}
    </InternalLink>
  );
}

function FooterColumn({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h2 className="text-body font-normal text-foreground">{title}</h2>
      <ul className="mt-5 space-y-2.5">{children}</ul>
    </section>
  );
}

interface FooterProps {
  basePath: string;
  locale: Locale;
  categoryLinks: ReactNode;
  policyLinks: ReactNode;
}

interface FooterCategoryLinksProps {
  rootCategories: Category[];
  basePath: string;
}

export function FooterCategoryLinks({
  rootCategories,
  basePath,
}: FooterCategoryLinksProps) {
  return rootCategories.map((category) => (
    <li key={category.id}>
      <FooterLink href={`${basePath}/c/${category.permalink}`} catalog>
        {category.name}
      </FooterLink>
    </li>
  ));
}

interface FooterPolicyLinksProps {
  policies: PolicyLink[];
  basePath: string;
}

/** The store's published policies, in the order the Store API lists them. */
export function FooterPolicyLinks({
  policies,
  basePath,
}: FooterPolicyLinksProps) {
  return policies.map((policy) => (
    <span key={policy.id}>
      <FooterLink
        href={`${basePath}/policies/${encodeURIComponent(policy.slug)}`}
        catalog
      >
        {policy.name}
      </FooterLink>
    </span>
  ));
}

export async function Footer({
  basePath,
  locale,
  categoryLinks,
  policyLinks,
}: FooterProps) {
  const [t, tn, tc, { name: storeName, company_registration, seller_pages }] =
    await Promise.all([
      getTranslations({ locale, namespace: "footer" }),
      getTranslations({ locale, namespace: "newsletter" }),
      getTranslations({ locale, namespace: "company.register" }),
      getStore(locale),
    ]);

  return (
    <footer className="border-t border-border bg-background text-foreground">
      <div className="w-full px-5 pt-16 pb-10 md:px-8 lg:pt-20 lg:pb-12">
        <div className="space-y-10 lg:grid lg:grid-cols-[minmax(0,4fr)_minmax(24rem,1.2fr)] lg:gap-x-10 lg:gap-y-10 lg:space-y-0 xl:gap-x-16">
          <div className="grid grid-cols-2 gap-x-8 gap-y-10 lg:grid-cols-3 lg:gap-x-10 xl:gap-x-16">
            <CatalogOnly>
              <FooterColumn title={t("shop")}>
                <li>
                  <FooterLink href={`${basePath}/products`} catalog>
                    {t("allProducts")}
                  </FooterLink>
                </li>
                <li>
                  <FooterLink href={`${basePath}/collections`} catalog>
                    {t("collections")}
                  </FooterLink>
                </li>
                {seller_pages && (
                  <li>
                    <FooterLink href={`${basePath}/sellers`} catalog>
                      {t("sellers")}
                    </FooterLink>
                  </li>
                )}
                {categoryLinks}
              </FooterColumn>
            </CatalogOnly>

            <FooterColumn title={t("account")}>
              <li>
                <FooterLink href={`${basePath}/account`}>
                  {t("myAccount")}
                </FooterLink>
              </li>
              <li>
                <FooterLink href={`${basePath}/account/orders`}>
                  {t("orderHistory")}
                </FooterLink>
              </li>
              <CatalogOnly>
                <li>
                  <FooterLink href={`${basePath}/cart`}>{t("cart")}</FooterLink>
                </li>
              </CatalogOnly>
              {company_registration && (
                <li>
                  <FooterLink href={`${basePath}${BUSINESS_REGISTRATION_PATH}`}>
                    {tc("title")}
                  </FooterLink>
                </li>
              )}
            </FooterColumn>

            {/* Demo-only: Remove for production. */}
            <FooterColumn title={t("resources")}>
              <li>
                <FooterLink href={githubUrl} external>
                  {t("forkOnGithub")}
                </FooterLink>
              </li>
              <li>
                <FooterLink href={quickstartUrl} external>
                  {t("quickstartGuide")}
                </FooterLink>
              </li>
              <li>
                <FooterLink href={learnMoreUrl} external>
                  {t("learnMore")}
                </FooterLink>
              </li>
            </FooterColumn>
          </div>

          <section className="lg:pl-2 xl:pl-6">
            <h2 className="max-w-md text-2xl leading-tight font-light tracking-tight text-foreground">
              {tn("heading")}
            </h2>
            <NewsletterSignup />
            <p className="mt-5 max-w-md text-sm font-light text-muted-foreground">
              {tn("consent")}
            </p>
          </section>
        </div>

        <div className="mt-16 border-t border-border pt-6">
          <div className="min-h-5">
            <LazyRegionPreferences variant="footer" />
          </div>

          <div className="mt-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              {policyLinks}
              <CookieSettings className={`${chromeLinkClass} cursor-pointer`} />
            </div>

            <p className="text-sm font-light text-muted-foreground">
              &copy; <CurrentYear /> {storeName}. {t("poweredBy")}{" "}
              <Link
                href="https://spreecommerce.org"
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-1 underline-offset-4 hover:text-foreground"
              >
                Spree Commerce
              </Link>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
