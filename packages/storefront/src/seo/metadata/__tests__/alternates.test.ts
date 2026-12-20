import { describe, expect, it, vi } from "vitest";
import {
  buildLocalizedAlternates,
  type HreflangCluster,
  translationFingerprint,
} from "../alternates";

const us = { marketId: "na", country: "us", locale: "en" };
const usDe = { marketId: "na", country: "us", locale: "de" };
const de = { marketId: "eu", country: "de", locale: "de" };

const cluster: HreflangCluster = {
  targets: [us, usDe, de],
  current: us,
  xDefault: us,
  contentDefaultLocale: "en",
  marketDefaultLocales: new Map([
    ["na", "en"],
    ["eu", "de"],
  ]),
};

const base = {
  storeUrl: "https://shop.example/",
  country: "us",
  locale: "en",
  path: "/products/tee",
};

describe("buildLocalizedAlternates", () => {
  it("links the page to itself only without Markets", async () => {
    expect(
      await buildLocalizedAlternates({ ...base, hreflangLocale: "en" }),
    ).toEqual({
      canonical: "https://shop.example/us/en/products/tee",
      languages: {
        en: "https://shop.example/us/en/products/tee",
        "x-default": "https://shop.example/us/en/products/tee",
      },
    });
  });

  it("links every route with regional codes when Markets span countries", async () => {
    expect(
      await buildLocalizedAlternates({
        ...base,
        hreflangLocale: "en",
        cluster,
      }),
    ).toEqual({
      canonical: "https://shop.example/us/en/products/tee",
      languages: {
        "en-US": "https://shop.example/us/en/products/tee",
        "de-US": "https://shop.example/us/de/products/tee",
        "de-DE": "https://shop.example/de/de/products/tee",
        "x-default": "https://shop.example/us/en/products/tee",
      },
    });
  });

  it("leaves out untranslated routes and points their canonical at the Market default", async () => {
    const english = translationFingerprint("Tee", "tee");
    const alternates = await buildLocalizedAlternates({
      ...base,
      locale: "de",
      hreflangLocale: "de",
      cluster: { ...cluster, current: usDe },
      currentResourceFingerprint: english,
      // Only Germany's Market has a German translation.
      resolvePath: async (target) =>
        target.marketId === "eu" && target.locale === "de"
          ? {
              path: "/products/shirt",
              fingerprint: translationFingerprint("Shirt"),
            }
          : { path: "/products/tee", fingerprint: english },
    });

    expect(alternates).toEqual({
      canonical: "https://shop.example/us/en/products/tee",
      languages: {
        "en-US": "https://shop.example/us/en/products/tee",
        "de-DE": "https://shop.example/de/de/products/shirt",
        "x-default": "https://shop.example/us/en/products/tee",
      },
    });
  });

  it("reports a failed lookup and leaves that route out", async () => {
    const failure = new Error("down");
    const onResolveError = vi.fn();
    const alternates = await buildLocalizedAlternates({
      ...base,
      hreflangLocale: "en",
      cluster,
      resolvePath: async (target) => {
        if (target.country === "de") throw failure;
        return { path: base.path, fingerprint: "" };
      },
      onResolveError,
    });

    expect(onResolveError).toHaveBeenCalledWith(failure);
    expect(Object.keys(alternates.languages)).toEqual([
      "en-US",
      "de-US",
      "x-default",
    ]);
  });
});
