import type { LocaleCode } from "@spree/sdk";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { BUSINESS_REGISTRATION_PATH } from "@/lib/companies";

const BENEFITS = ["pricing", "quickOrder", "team", "orders"] as const;

interface BusinessSectionProps {
  basePath: string;
  locale: LocaleCode;
}

/**
 * Invites businesses to register their company, in the words the registration
 * page uses. Only for a store that takes registrations.
 */
export async function BusinessSection({
  basePath,
  locale,
}: BusinessSectionProps) {
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "company",
  });

  return (
    <section
      aria-labelledby="home-business"
      className="bg-background py-16 md:py-24"
    >
      <div className="px-5 pb-8 md:px-8 md:pb-10">
        <h2
          id="home-business"
          className="text-2xl font-light tracking-tight text-foreground md:text-3xl"
        >
          {t("register.promptTitle")}
        </h2>
      </div>

      <div className="mx-5 grid gap-10 bg-muted p-8 md:mx-8 md:p-12 lg:grid-cols-2 lg:items-center lg:gap-16">
        <div>
          <p className="max-w-md text-lg font-light text-foreground">
            {t("register.promptDescription")}
          </p>
          <Button asChild className="mt-7">
            <Link href={`${basePath}${BUSINESS_REGISTRATION_PATH}`}>
              {t("register.title")}
            </Link>
          </Button>
        </div>

        <div>
          <p className="text-body font-light text-muted-foreground">
            {t("benefits.title")}
          </p>
          <ul className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {BENEFITS.map((benefit) => (
              <li key={benefit} className="border-t border-border pt-4">
                <h3 className="text-body font-normal text-foreground">
                  {t(`benefits.${benefit}.title`)}
                </h3>
                <p className="mt-2 text-body text-muted-foreground">
                  {t(`benefits.${benefit}.description`)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
