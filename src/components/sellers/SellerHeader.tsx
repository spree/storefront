import type { Seller } from "@spree/sdk";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ListingHeader } from "@/components/products/ProductListing";
import { ChevronRight } from "@/components/ui/icons";
import { SellerImage } from "@/components/ui/seller-image";

interface SellerHeaderProps {
  seller: Seller;
  basePath: string;
  locale: Locale;
  /** The product count beside the name, usually a <ListingCount />. */
  count?: ReactNode;
}

/**
 * Breadcrumb, logo, name, about text, policies and cover photo of a seller
 * profile, in the same header as category and collection pages.
 */
export async function SellerHeader({
  seller,
  basePath,
  locale,
  count,
}: SellerHeaderProps): Promise<React.JSX.Element> {
  const [t, tNavigation] = await Promise.all([
    getTranslations({ locale, namespace: "sellers" }),
    getTranslations({ locale, namespace: "navigation" }),
  ]);
  const logoUrl = seller.square_logo_url || seller.logo_url;
  const policies = (seller.policies ?? []).filter(
    (policy) => policy.body_html || policy.body,
  );

  const description = seller.about_html ? (
    <div
      className="prose max-w-none text-body font-light text-inherit prose-p:my-0 prose-a:text-inherit"
      dangerouslySetInnerHTML={{ __html: seller.about_html }}
    />
  ) : seller.about ? (
    <p className="whitespace-pre-wrap">{seller.about}</p>
  ) : undefined;

  const logo = logoUrl ? (
    <div className="relative size-14 shrink-0 overflow-hidden rounded-full border border-border bg-muted md:size-20">
      <SellerImage
        src={logoUrl}
        alt={t("logoAlt", { name: seller.name })}
        fill
        sizes="80px"
        className="object-cover"
      />
    </div>
  ) : undefined;

  const policyList =
    policies.length > 0 ? (
      <section aria-labelledby="seller-policies" className="mt-8 max-w-2xl">
        <h2 id="seller-policies" className="sr-only">
          {t("policies")}
        </h2>
        <div className="border-y border-border">
          {policies.map((policy, index) => (
            <details
              key={policy.id}
              className={index > 0 ? "group border-t border-border" : "group"}
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-xl font-light tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground [&::-webkit-details-marker]:hidden">
                {policy.name}
                <ChevronRight
                  aria-hidden="true"
                  className="size-5 shrink-0 transition-transform duration-200 group-open:rotate-90 motion-reduce:transition-none"
                />
              </summary>
              {policy.body_html ? (
                <div
                  className="prose prose-neutral max-w-none pb-6 text-body font-light text-muted-foreground prose-p:my-2 prose-a:text-foreground"
                  dangerouslySetInnerHTML={{ __html: policy.body_html }}
                />
              ) : (
                <p className="whitespace-pre-wrap pb-6 text-body font-light text-muted-foreground">
                  {policy.body}
                </p>
              )}
            </details>
          ))}
        </div>
      </section>
    ) : undefined;

  return (
    <ListingHeader
      variant="banner"
      title={seller.name}
      description={description}
      breadcrumbs={[
        { label: t("allSellers"), href: `${basePath}/sellers` },
        { label: seller.name },
      ]}
      breadcrumbLabel={tNavigation("breadcrumb")}
      imageUrl={seller.cover_photo_url}
      count={count}
      logo={logo}
      details={policyList}
      className="mb-4 md:mb-6"
    />
  );
}
