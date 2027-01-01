import type { Product } from "@spree/sdk";
import { ProductCard } from "@/components/products/ProductCard";

/** The "Related Products" section; renders nothing without products. */
export function RelatedProductsGrid({
  basePath,
  categoryId,
  products,
  title,
}: {
  basePath: string;
  categoryId: string;
  products: readonly Product[];
  title: string;
}) {
  if (products.length === 0) return null;

  return (
    <section
      aria-labelledby="related-products-title"
      className="mt-16 w-full space-y-8 md:mt-24 md:space-y-10"
    >
      <h2
        className="text-2xl font-light tracking-tight text-foreground md:text-3xl"
        id="related-products-title"
      >
        {title}
      </h2>
      <div className="grid grid-cols-2 gap-x-3 gap-y-10 md:gap-x-5 lg:grid-cols-4">
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            basePath={basePath}
            categoryId={categoryId}
            variant="listing"
          />
        ))}
      </div>
    </section>
  );
}
