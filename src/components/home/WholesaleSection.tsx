import type { LocaleCode } from "@spree/sdk";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { isWholesaleEnabled } from "@/lib/spree";

interface WholesaleSectionProps {
  basePath: string;
  locale: LocaleCode;
}

/**
 * Trade portal pitch on the homepage. Static by design — no data fetching, so
 * the statically prerendered homepage stays static.
 */
export async function WholesaleSection({
  basePath,
  locale,
}: WholesaleSectionProps) {
  // Opt-in addon: no wholesale pitch on DTC-only storefronts.
  if (!isWholesaleEnabled()) return null;

  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "home",
  });

  const benefits = [
    {
      title: t("wholesaleBenefitPricingTitle"),
      description: t("wholesaleBenefitPricingDescription"),
    },
    {
      title: t("wholesaleBenefitQuickOrderTitle"),
      description: t("wholesaleBenefitQuickOrderDescription"),
    },
    {
      title: t("wholesaleBenefitOrdersTitle"),
      description: t("wholesaleBenefitOrdersDescription"),
    },
  ];

  return (
    <section
      aria-labelledby="home-wholesale"
      className="bg-background py-16 md:py-24"
    >
      <div className="px-5 pb-8 md:px-8 md:pb-10">
        <h2
          id="home-wholesale"
          className="text-2xl font-light tracking-tight text-foreground md:text-3xl"
        >
          {t("wholesaleTitle")}
        </h2>
      </div>

      <div className="mx-5 grid gap-10 bg-muted p-8 md:mx-8 md:p-12 lg:grid-cols-2 lg:items-center lg:gap-16">
        <div>
          <p className="inline-flex border-b border-foreground pb-1 text-[0.8125rem] text-foreground uppercase">
            {t("wholesaleBadge")}
          </p>
          <p className="mt-6 max-w-md text-lg font-light text-foreground">
            {t("wholesaleDescription")}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild>
              <Link href={`${basePath}/wholesale`}>
                {t("wholesaleCtaPrimary")}
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href={`${basePath}/wholesale/apply`}>
                {t("wholesaleCtaSecondary")}
              </Link>
            </Button>
          </div>
        </div>

        {/* What approved buyers get: two-up on tablets so it doesn't look sparse */}
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          {benefits.map((benefit) => (
            <li
              key={benefit.title}
              className="border-t border-border pt-4 first:border-t-0 first:pt-0 sm:border-t-0 sm:pt-0 lg:border-t lg:pt-4 lg:first:border-t-0 lg:first:pt-0"
            >
              <h3 className="text-body font-normal text-foreground">
                {benefit.title}
              </h3>
              <p className="mt-2 text-body text-muted-foreground">
                {benefit.description}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
