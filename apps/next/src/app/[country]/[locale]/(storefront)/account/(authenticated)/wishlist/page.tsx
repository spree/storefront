import Link from "next/link";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import {
  AccountEmptyState,
  AccountSectionHeader,
  AccountSurface,
} from "@/components/account/AccountUi";
import { Button } from "@/components/ui/button";
import { Heart } from "@/components/ui/icons";
import {
  WishlistGrid,
  type WishlistGridItem,
} from "@/components/wishlist/WishlistGrid";
import { routeParams } from "@/i18n/route-params";
import { getDefaultWishlist } from "@/lib/data/wishlists";

interface WishlistPageProps {
  params: Promise<{ country: string; locale: string }>;
}

export default async function WishlistPage({ params }: WishlistPageProps) {
  await connection();
  const { country, locale } = routeParams(await params);
  const basePath = `/${country}/${locale}`;
  const [t, wishlist] = await Promise.all([
    getTranslations({ locale: locale as Locale, namespace: "wishlist" }),
    getDefaultWishlist(),
  ]);
  // An item whose product is no longer sold comes back without one.
  const items: WishlistGridItem[] = (wishlist?.items ?? []).flatMap((item) =>
    item.product ? [{ id: item.id, product: item.product }] : [],
  );

  return (
    <div className="space-y-6">
      <AccountSurface>
        <AccountSectionHeader as="h1" title={t("title")} />
      </AccountSurface>

      <WishlistGrid
        items={items}
        basePath={basePath}
        emptyState={
          <AccountEmptyState
            icon={<Heart aria-hidden="true" className="size-5" />}
            title={t("emptyTitle")}
            description={t("emptyDescription")}
            action={
              <Button asChild variant="outline">
                <Link href={`${basePath}/products`}>{t("browseProducts")}</Link>
              </Button>
            }
          />
        }
      />
    </div>
  );
}
