import type {
  buildCategoriesMetadata,
  buildCategoryMetadata,
  buildCollectionMetadata,
  buildCollectionsMetadata,
  buildHomeMetadata,
  buildProductMetadata,
  buildProductsMetadata,
  buildStoreMetadata,
  SeoMetadata,
} from "@spree/storefront/seo";
import type { Metadata } from "next";
import { describe, expectTypeOf, it } from "vitest";

// @spree/storefront/seo cannot import Next.js, so its builders return its
// own `SeoMetadata`. This file proves at type level that every value they
// return is a Next.js `Metadata`: `pnpm run typecheck` fails here if the two
// drift apart, for example when Next.js narrows a field.
describe("SeoMetadata", () => {
  it("is assignable to Next.js Metadata", () => {
    expectTypeOf<SeoMetadata>().toExtend<Metadata>();
  });

  it("is what every metadata builder returns", () => {
    expectTypeOf<
      ReturnType<typeof buildProductMetadata>
    >().toExtend<Metadata>();
    expectTypeOf<
      ReturnType<typeof buildCategoryMetadata>
    >().toExtend<Metadata>();
    expectTypeOf<
      ReturnType<typeof buildCollectionMetadata>
    >().toExtend<Metadata>();
    expectTypeOf<
      ReturnType<typeof buildCollectionsMetadata>
    >().toExtend<Metadata>();
    expectTypeOf<
      ReturnType<typeof buildProductsMetadata>
    >().toExtend<Metadata>();
    expectTypeOf<
      ReturnType<typeof buildCategoriesMetadata>
    >().toExtend<Metadata>();
    expectTypeOf<ReturnType<typeof buildHomeMetadata>>().toExtend<Metadata>();
    expectTypeOf<ReturnType<typeof buildStoreMetadata>>().toExtend<Metadata>();
  });

  it("keeps each field's shape, not just the object's", () => {
    expectTypeOf<SeoMetadata["openGraph"]>().toExtend<Metadata["openGraph"]>();
    expectTypeOf<SeoMetadata["twitter"]>().toExtend<Metadata["twitter"]>();
    expectTypeOf<SeoMetadata["alternates"]>().toExtend<
      Metadata["alternates"]
    >();
    expectTypeOf<SeoMetadata["title"]>().toExtend<Metadata["title"]>();
    expectTypeOf<SeoMetadata["other"]>().toExtend<Metadata["other"]>();
  });
});
