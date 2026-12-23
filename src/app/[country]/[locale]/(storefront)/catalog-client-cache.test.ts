import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Next.js reads `unstable_dynamicStaleTime` from the page source at build
// time, so the test reads the source too rather than importing the page.
const CATALOG_PAGES = [
  "page.tsx",
  "products/page.tsx",
  "products/[slug]/page.tsx",
  "c/[...permalink]/page.tsx",
  "collections/page.tsx",
  "collections/[permalink]/page.tsx",
  "sellers/page.tsx",
  "sellers/[slug]/page.tsx",
];

describe("catalog pages' client router cache", () => {
  it.each(CATALOG_PAGES)(
    "%s keeps its dynamic payload for the catalog client stale window",
    (page) => {
      const source = readFileSync(join(__dirname, page), "utf8");
      expect(source).toMatch(
        /^export const unstable_dynamicStaleTime = 300;$/m,
      );
    },
  );
});
