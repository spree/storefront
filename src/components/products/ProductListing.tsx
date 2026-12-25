import type {
  CurrencyCode,
  PaginatedResponse,
  Product,
  ProductFiltersResponse,
  ProductListParams,
} from "@spree/sdk";
import Image from "next/image";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { type ReactElement, type ReactNode, Suspense } from "react";
import { ForgetPageOnLeave } from "@/components/navigation/ForgetPageOnLeave";
import { IntentLink } from "@/components/navigation/IntentLink";
import { InfiniteProductList } from "@/components/products/InfiniteProductList";
import { ListingAnalytics } from "@/components/products/ListingAnalytics";
import { ListingFilterBar } from "@/components/products/ListingFilterBar";
import { ProductListingSkeleton } from "@/components/products/ProductListingSkeleton";
import { JsonLd } from "@/components/seo/JsonLd";
import { buttonVariants } from "@/components/ui/button";
import {
  LISTING_PAGE_SIZE,
  PRODUCT_CARD_FIELDS,
  PRODUCT_CARD_SWATCH_EXPAND,
} from "@/lib/data/cached";
import { buildItemListJsonLd } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { getActiveFilterCount } from "@/lib/utils/filters";
import {
  type ListingSearchParams,
  listingKey,
} from "@/lib/utils/listing-search-params";
import {
  buildProductQueryParams,
  wrapInRansackParams,
} from "@/lib/utils/product-query";

interface ProductListingProps {
  state: ListingSearchParams;
  basePath: string;
  currency?: CurrencyCode;
  locale: Locale;
  listId: string;
  listName: string;
  categoryId?: string;
  /** Extra params always merged into the products list fetch (e.g. in_category). */
  baseParams?: ProductListParams;
  /**
   * Server action fetching a page of products. Must be a server action
   * reference (not an inline closure) so it can be passed to the client
   * InfiniteProductList island for subsequent load-more calls.
   */
  fetchProducts: (
    params: ProductListParams,
  ) => Promise<PaginatedResponse<Product>>;
  /** Fetcher for the facet data (filters + sort options). Server-only. */
  fetchFilters: (
    params: Record<string, unknown>,
  ) => Promise<ProductFiltersResponse>;
  /** Shown when the fetch returns zero results. */
  emptyMessage?: string;
  /** When set, the first page of products is described as a JSON-LD ItemList. */
  storeUrl?: string;
  /**
   * Whether cards carry the wishlist heart. The wishlist belongs to the
   * storefront channel, so the wholesale portal turns it off.
   */
  showWishlist?: boolean;
}

/**
 * Server-rendered product listing. Fetches products + facet data in
 * parallel inside a Suspense boundary so the surrounding shell (header,
 * breadcrumbs, banner) can stream immediately.
 *
 * Filter / sort / query state lives in the URL via ListingSearchParams.
 * Click handlers in the filter bar write to the URL with router.push
 * inside a startTransition, which triggers a soft navigation and
 * re-runs this server component.
 *
 * The Suspense boundary is intentionally NOT keyed on listing state.
 * On first load the fallback shows the skeleton, but on subsequent
 * filter / sort / query changes useTransition keeps the previous tree
 * visible while the new server render resolves — the filter bar and
 * grid then swap atomically, without flashing a skeleton in between.
 *
 * Pagination uses infinite scroll: the server renders page 1, and
 * the client InfiniteProductList island fetches subsequent pages via
 * the same server action on scroll. The island is keyed on the full
 * listing state so every filter / sort / query change remounts it
 * with the new server-provided page 1, atomically replacing the old
 * grid without any loading fallback being shown.
 */
export function ProductListing(props: ProductListingProps): ReactElement {
  return (
    <Suspense fallback={<ProductListingSkeleton />}>
      <ProductListingInner {...props} />
    </Suspense>
  );
}

async function ProductListingInner({
  state,
  basePath,
  currency,
  locale,
  listId,
  listName,
  categoryId,
  baseParams,
  fetchProducts,
  fetchFilters,
  emptyMessage,
  storeUrl,
  showWishlist = true,
}: ProductListingProps): Promise<ReactElement> {
  const t = await getTranslations({ locale, namespace: "products" });

  const queryParams = buildProductQueryParams(state.filters, state.query);
  const isFiltered =
    Boolean(state.query) || getActiveFilterCount(state.filters) > 0;

  // Base SDK list params for the current filter/sort/query state.
  // The client island reuses this when fetching subsequent pages.
  //
  // `fields` and `expand` are applied LAST so neither `queryParams` nor `baseParams`
  // can accidentally override the narrowed card-fields set. This
  // restricts the payload to what <ProductCard> and listing analytics
  // actually read — shrinking the cached entry, the RSC→client
  // serialization, and the streaming HTML.
  const listParams = buildListingParams(state, baseParams);

  // Filters fetch: Ransack-wrapped with the same active filter
  // context, so facet counts reflect the user's current selection.
  // Sort is stripped because facet counts are independent of sort
  // order — keeping it in the args would bust the cache on every
  // sort change for no functional reason.
  const { sort: _sort, ...filterQueryParams } = queryParams;
  const filterFetchParams = wrapInRansackParams({
    ...filterQueryParams,
    ...baseParams,
  });

  // Products fetch intentionally un-caught: a failure here is a real
  // error (backend down, bad params) and should bubble to the route
  // error boundary rather than masquerade as a legitimate empty
  // results page. Filters fetch is cosmetic (facet counts) so we fall
  // back to a bare filter bar on failure.
  const [productsResponse, filtersResponse] = await Promise.all([
    fetchProducts({ ...listParams, page: 1 }),
    fetchFilters(filterFetchParams).catch((error) => {
      unstable_rethrow(error);
      console.error("ProductListing: filters fetch failed", error);
      return null;
    }),
  ]);

  const products = productsResponse.data;
  const totalCount = productsResponse.meta.count;
  const totalPages = productsResponse.meta.pages;

  const hasResults = products.length > 0;

  return (
    <>
      <ListingFilterBar
        filtersData={filtersResponse}
        activeFilters={state.filters}
      />
      {filtersResponse === null && <ForgetPageOnLeave />}

      <div className="mt-6 space-y-8">
        {hasResults ? (
          <>
            {storeUrl && (
              <JsonLd
                data={buildItemListJsonLd(products, basePath, storeUrl)}
              />
            )}
            <InfiniteProductList
              // Remount on any filter / sort / query change so the
              // island picks up the new initialProducts and resets its
              // accumulated scroll state. The swap is atomic — because
              // the surrounding Suspense boundary isn't keyed and the
              // new instance mounts with products already populated,
              // the user sees the grid update in place with no loading
              // fallback shown.
              key={listingKey(state)}
              initialProducts={products}
              initialPage={1}
              totalPages={totalPages}
              totalCount={totalCount}
              listParams={listParams}
              fetchPage={fetchProducts}
              basePath={basePath}
              categoryId={categoryId}
              listId={listId}
              listName={listName}
              currency={currency}
              showWishlist={showWishlist}
            />
            <ListingAnalytics
              products={products}
              listId={listId}
              listName={listName}
              query={state.query}
              currency={currency}
              stateKey={listingKey(state)}
            />
          </>
        ) : (
          <div className="bg-muted p-8 md:p-12">
            <h2 className="text-2xl font-light tracking-tight text-foreground md:text-3xl">
              {t("noProductsFound")}
            </h2>
            <p className="mt-4 max-w-2xl text-body text-muted-foreground">
              {/* The page's own empty message only fits an unfiltered list. */}
              {(!isFiltered && emptyMessage) || t("tryAdjustingFilters")}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href={basePath || "/"}
                className={buttonVariants({ variant: "secondary" })}
              >
                {t("backToHome")}
              </Link>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

/** The SDK list params of a listing's state. `fields` and `expand` go last
 * so neither the query nor `baseParams` can widen the card's field set. */
function buildListingParams(
  state: ListingSearchParams,
  baseParams?: ProductListParams,
): ProductListParams {
  return {
    limit: LISTING_PAGE_SIZE,
    ...buildProductQueryParams(state.filters, state.query),
    ...baseParams,
    fields: PRODUCT_CARD_FIELDS,
    expand: PRODUCT_CARD_SWATCH_EXPAND,
  };
}

/**
 * The listing's product count, shown as a grey "(32)" beside the page title.
 * It makes the same first-page request as ProductListing, which the cached
 * data functions answer once. Render it in ListingHeader's `count` slot,
 * which wraps it in its own Suspense boundary.
 */
export async function ListingCount({
  state,
  baseParams,
  fetchProducts,
  locale,
  compact = false,
}: Pick<
  ProductListingProps,
  "state" | "baseParams" | "fetchProducts" | "locale"
> & {
  /** Smaller on phones, to match a title that shares its line with a logo. */
  compact?: boolean;
}): Promise<ReactElement | null> {
  const [t, response] = await Promise.all([
    getTranslations({ locale, namespace: "products" }),
    fetchProducts({ ...buildListingParams(state, baseParams), page: 1 }).catch(
      (error) => {
        unstable_rethrow(error);
        return null;
      },
    ),
  ]);
  if (!response) return <ForgetPageOnLeave />;
  const count = response.meta.count;

  return (
    <p
      className={cn(
        "shrink-0 text-muted-foreground tabular-nums",
        compact ? "text-3xl font-light md:text-display" : "text-display",
      )}
    >
      <span aria-hidden="true">({count})</span>
      <span className="sr-only">{t("productCount", { count })}</span>
    </p>
  );
}

/** Horizontal padding every listing page shares; the toolbar and category
 * header bleed out of it with matching negative margins. */
export const LISTING_SECTION_CLASS_NAME = "w-full px-5 pb-16 md:px-8";

export interface ListingBreadcrumb {
  label: string;
  /** Omitted for the current page. */
  href?: string;
}

interface ListingHeaderProps {
  title: string;
  description?: ReactNode;
  breadcrumbs?: ListingBreadcrumb[];
  /** Accessible name of the breadcrumb navigation. */
  breadcrumbLabel?: string;
  /**
   * `banner` is the category and collection header, which shows the
   * merchant's image under the title when there is one; `page` is the plain
   * heading of the all-products and search pages.
   */
  variant?: "banner" | "page";
  imageUrl?: string | null;
  /** The product count beside the title, usually a <ListingCount />. */
  count?: ReactNode;
  /** An image before the title, such as a seller's logo. */
  logo?: ReactNode;
  /** Content under the description, above the banner image, such as a
   * seller's policies. */
  details?: ReactNode;
  /** A row under the title, such as the subcategory tabs. */
  children?: ReactNode;
  className?: string;
}

/**
 * The heading of a product listing page: a large light title with the
 * product count in grey at the right, the description, and an optional row
 * of tabs below.
 */
export function ListingHeader({
  title,
  description,
  breadcrumbs = [],
  breadcrumbLabel = "Breadcrumb",
  variant = "page",
  imageUrl,
  count,
  logo,
  details,
  children,
  className,
}: ListingHeaderProps): ReactElement {
  return (
    <header className={cn("pt-10 md:pt-16", className)}>
      {breadcrumbs.length > 0 && (
        <ListingBreadcrumbs
          breadcrumbs={breadcrumbs}
          label={breadcrumbLabel}
          className="mb-6 text-sm text-muted-foreground md:mb-8"
          currentClassName="truncate text-foreground"
          linkClassName="truncate transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground"
        />
      )}

      <div
        className={cn(
          "flex justify-between gap-x-8 gap-y-2",
          // With a logo the name, logo and count share one line on phones,
          // so a long name is cut off rather than pushing the count down.
          logo
            ? "items-center gap-x-3 md:flex-wrap md:gap-x-8"
            : "flex-wrap items-baseline",
        )}
      >
        <div className="flex min-w-0 items-center gap-3 md:gap-6">
          {logo}
          <h1
            title={logo ? title : undefined}
            className={cn(
              "min-w-0 text-foreground",
              logo
                ? "truncate text-3xl font-light max-md:tracking-tight md:overflow-visible md:text-display md:break-words md:text-balance md:whitespace-normal"
                : "text-display break-words text-balance",
            )}
          >
            {title}
          </h1>
        </div>
        {count && <Suspense fallback={null}>{count}</Suspense>}
      </div>

      {description && (
        <div className="mt-5 max-w-2xl text-body text-muted-foreground">
          {description}
        </div>
      )}

      {details}

      {variant === "banner" && imageUrl && (
        <div className="relative -mx-5 mt-8 aspect-[2/1] overflow-hidden bg-muted md:mx-0 md:mt-10 md:aspect-[3/1]">
          <Image
            src={imageUrl}
            alt=""
            fill
            priority
            sizes="100vw"
            className="object-cover"
          />
        </div>
      )}

      {children}
    </header>
  );
}

function ListingBreadcrumbs({
  breadcrumbs,
  label,
  className,
  currentClassName,
  linkClassName,
}: {
  breadcrumbs: ListingBreadcrumb[];
  label: string;
  className: string;
  currentClassName?: string;
  linkClassName: string;
}): ReactElement {
  return (
    <nav aria-label={label} className={className}>
      <ol className="flex flex-wrap items-center gap-2">
        {breadcrumbs.map((breadcrumb, index) => (
          <li
            key={`${index}-${breadcrumb.label}`}
            className={
              index > 0 ? "flex min-w-0 items-center gap-2" : "min-w-0"
            }
          >
            {index > 0 && <span aria-hidden="true">/</span>}
            {breadcrumb.href ? (
              <IntentLink href={breadcrumb.href} className={linkClassName}>
                {breadcrumb.label}
              </IntentLink>
            ) : (
              <span aria-current="page" className={currentClassName}>
                {breadcrumb.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
