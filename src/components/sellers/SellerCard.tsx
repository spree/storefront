import type { Seller } from "@spree/sdk";
import { IntentLink } from "@/components/navigation/IntentLink";
import { SellerImage } from "@/components/ui/seller-image";

interface SellerCardProps {
  seller: Seller;
  basePath: string;
  logoAlt: string;
  visitShopLabel: string;
}

export function SellerCard({
  seller,
  basePath,
  logoAlt,
  visitShopLabel,
}: SellerCardProps): React.JSX.Element {
  const logo = seller.square_logo_url || seller.logo_url;

  return (
    <IntentLink
      href={`${basePath}/sellers/${seller.slug}`}
      className="group flex w-full min-w-0 flex-col text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground focus-visible:ring-offset-4"
    >
      <div className="relative aspect-[3/1] w-full overflow-hidden bg-muted">
        {seller.cover_photo_url && (
          <SellerImage
            src={seller.cover_photo_url}
            alt=""
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover object-center transition duration-700 motion-reduce:transition-none group-hover:scale-[1.03]"
          />
        )}
      </div>

      <div className="flex flex-1 flex-col bg-background">
        <div className="relative z-10 -mt-8 ml-0 h-16 w-16 overflow-hidden rounded-full border-4 border-background bg-muted">
          <SellerImage
            src={logo}
            alt={logoAlt}
            fill
            sizes="64px"
            className="object-cover"
            iconClassName="w-6 h-6"
          />
        </div>

        <div className="mt-3 flex flex-1 flex-col space-y-1">
          <h2 className="line-clamp-2 text-xl font-light tracking-tight text-foreground md:text-2xl">
            {seller.name}
          </h2>
          {seller.about && (
            <p className="line-clamp-2 text-body text-muted-foreground">
              {seller.about}
            </p>
          )}
          <span className="mt-auto self-start pt-3 text-[0.8125rem] text-foreground uppercase underline decoration-1 underline-offset-4">
            {visitShopLabel}
          </span>
        </div>
      </div>
    </IntentLink>
  );
}
