// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("./sitemap", () => ({ generateSitemaps: async () => [{ id: 0 }] }));
vi.mock("@/lib/store", () => ({ getStoreUrl: () => "https://shop.example" }));

import robots from "./robots";

type Rule = { allow: boolean; pattern: string };

/** A robots.txt path pattern as a regular expression: `*` is any run, `$` the end. */
function toRegExp(pattern: string): RegExp {
  const source = pattern
    .split("")
    .map((char, index) => {
      if (char === "*") return ".*";
      if (char === "$" && index === pattern.length - 1) return "$";
      return char.replace(/[.+?^${}()|[\]\\/]/g, "\\$&");
    })
    .join("");
  return new RegExp(`^${source}`);
}

/**
 * Whether a crawler may fetch a path, as Google, Bing and RFC 9309 decide:
 * the longest matching rule wins, and allow wins a tie.
 */
function isAllowed(rules: Rule[], path: string): boolean {
  const matches = rules
    .filter((rule) => toRegExp(rule.pattern).test(path))
    .sort(
      (a, b) =>
        b.pattern.length - a.pattern.length ||
        Number(b.allow) - Number(a.allow),
    );
  return matches[0]?.allow ?? true;
}

async function rulesForEveryone(): Promise<Rule[]> {
  const { rules } = await robots();
  const group = (Array.isArray(rules) ? rules : [rules]).find(
    (rule) => rule.userAgent === "*",
  );
  const list = (value: string | string[] | undefined) =>
    value === undefined ? [] : Array.isArray(value) ? value : [value];
  return [
    ...list(group?.allow).map((pattern) => ({ allow: true, pattern })),
    ...list(group?.disallow).map((pattern) => ({ allow: false, pattern })),
  ];
}

describe("robots.txt", () => {
  it.each([
    "/us/en/c/men.md?page=2",
    "/us/en/collections.md?page=3",
    "/us/en/collections/summer.md?page=2",
    "/us/en/products.md?q=tee&page=2",
    "/us/en/products.md?q=tee",
    "/us/en/c/men.md",
    "/us/en/c/men",
  ])("lets crawlers fetch %s", async (path) => {
    expect(isAllowed(await rulesForEveryone(), path)).toBe(true);
  });

  it.each([
    "/us/en/c/men?page=2",
    "/us/en/collections?page=2",
    "/us/en/products?q=tee&page=2",
    "/us/en/products?q=tee.md&page=2",
    "/us/en/c/men?sort=price",
    "/us/en/account",
  ])("keeps crawlers out of %s", async (path) => {
    expect(isAllowed(await rulesForEveryone(), path)).toBe(false);
  });
});
