import type { Collection } from "@spree/sdk";
import { IntentLink } from "@/components/navigation/IntentLink";
import { ProductImage } from "@/components/ui/product-image";

interface CollectionCardProps {
  collection: Collection;
  basePath: string;
  productCountLabel: string;
  viewLabel: string;
}

export function CollectionCard({
  collection,
  basePath,
  productCountLabel,
  viewLabel,
}: CollectionCardProps): React.JSX.Element {
  const image = collection.image_url || collection.square_image_url;
  const imageAlt = collection.image_url
    ? collection.image_alt
    : collection.square_image_alt;

  return (
    <IntentLink
      href={`${basePath}/collections/${collection.permalink}`}
      className="group flex w-full min-w-0 flex-col text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground focus-visible:ring-offset-4"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
        <ProductImage
          src={image}
          alt={imageAlt ?? ""}
          fill
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className="object-cover object-center transition duration-700 motion-reduce:transition-none group-hover:scale-[1.03]"
        />
      </div>

      <div className="flex flex-1 flex-col space-y-1 bg-background pt-4">
        <h2 className="line-clamp-2 text-xl font-light tracking-tight text-foreground md:text-2xl">
          {collection.name}
        </h2>
        <p className="text-sm text-muted-foreground">{productCountLabel}</p>
        {collection.description && (
          <p className="line-clamp-2 text-body text-muted-foreground">
            {collection.description}
          </p>
        )}
        <span className="mt-auto self-start pt-3 text-[0.8125rem] text-foreground uppercase underline decoration-1 underline-offset-4">
          {viewLabel}
        </span>
      </div>
    </IntentLink>
  );
}
