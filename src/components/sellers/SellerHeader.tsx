import type { Seller } from "@spree/sdk";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChevronDown } from "@/components/ui/icons";
import { SellerImage } from "@/components/ui/seller-image";

interface SellerHeaderProps {
  seller: Seller;
  basePath: string;
  locale: Locale;
}

/** Cover photo, logo, name, about text and policies of a seller profile. */
export async function SellerHeader({
  seller,
  basePath,
  locale,
}: SellerHeaderProps): Promise<React.JSX.Element> {
  const [t, tNavigation] = await Promise.all([
    getTranslations({ locale, namespace: "sellers" }),
    getTranslations({ locale, namespace: "navigation" }),
  ]);
  const logo = seller.square_logo_url || seller.logo_url;
  const policies = (seller.policies ?? []).filter(
    (policy) => policy.body_html || policy.body,
  );

  return (
    <header>
      <div className="relative -mx-4 h-48 overflow-hidden border-b border-border bg-muted sm:h-64 lg:-mx-8">
        {seller.cover_photo_url && (
          <SellerImage
            src={seller.cover_photo_url}
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover"
          />
        )}
      </div>

      <nav
        aria-label={tNavigation("breadcrumb")}
        className="pt-6 text-xs leading-4 font-normal text-muted-foreground uppercase"
      >
        <ol className="flex flex-wrap items-center gap-2">
          <li className="min-w-0">
            <Link
              href={`${basePath}/sellers`}
              className="transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {t("allSellers")}
            </Link>
          </li>
          <li className="flex min-w-0 items-center gap-2">
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="truncate">
              {seller.name}
            </span>
          </li>
        </ol>
      </nav>

      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border border-border bg-muted sm:h-24 sm:w-24">
          <SellerImage
            src={logo}
            alt={t("logoAlt", { name: seller.name })}
            fill
            sizes="96px"
            className="object-cover"
          />
        </div>
        <h1 className="text-2xl leading-tight font-normal break-words text-foreground md:text-3xl">
          {seller.name}
        </h1>
      </div>

      {(seller.about_html || seller.about) && (
        <section aria-labelledby="seller-about" className="mt-6 max-w-2xl">
          <h2 id="seller-about" className="sr-only">
            {t("about")}
          </h2>
          {seller.about_html ? (
            <div
              className="prose max-w-none text-xs leading-6 text-muted-foreground"
              dangerouslySetInnerHTML={{ __html: seller.about_html }}
            />
          ) : (
            <p className="whitespace-pre-wrap text-xs leading-6 text-muted-foreground">
              {seller.about}
            </p>
          )}
        </section>
      )}

      {policies.length > 0 && (
        <section aria-labelledby="seller-policies" className="mt-6 max-w-2xl">
          <h2
            id="seller-policies"
            className="text-xs font-semibold tracking-wider text-foreground uppercase"
          >
            {t("policies")}
          </h2>
          <div className="mt-2 border-t border-border">
            {policies.map((policy) => (
              <details key={policy.id} className="group border-b border-border">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-xs tracking-wider text-foreground uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                  {policy.name}
                  <ChevronDown
                    aria-hidden="true"
                    className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
                  />
                </summary>
                {policy.body_html ? (
                  <div
                    className="prose max-w-none pb-5 text-xs leading-5 text-muted-foreground"
                    dangerouslySetInnerHTML={{ __html: policy.body_html }}
                  />
                ) : (
                  <p className="whitespace-pre-wrap pb-5 text-xs leading-5 text-muted-foreground">
                    {policy.body}
                  </p>
                )}
              </details>
            ))}
          </div>
        </section>
      )}
    </header>
  );
}
