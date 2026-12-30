import { describe, expect, it } from "vitest";
import { resolveLocalPath } from "../path";

describe("resolveLocalPath", () => {
  it.each([
    ["/us/en/cart", "/us/en/cart"],
    [
      "/us/en/products/mug?category_id=3#specs",
      "/us/en/products/mug?category_id=3#specs",
    ],
    [["/us/en/cart", "/us/en/account"], "/us/en/cart"],
    // An encoded path is ordinary data inside a query value.
    [
      "/us/en/cart?redirect=%2Fus%2Fen%2Fcart",
      "/us/en/cart?redirect=%2Fus%2Fen%2Fcart",
    ],
  ])("resolves a same-origin path: %s", (value, expected) => {
    expect(resolveLocalPath(value)).toBe(expected);
  });

  it.each([
    "https://example.com/us/en/cart",
    "//example.com/us/en/cart",
    // Dot segments the parser folds into a leading "//".
    "/.//example.com/us/en/cart",
    "/..//example.com/us/en/cart",
    "/%2e%2e//example.com/us/en/cart",
    "/\\example.com/us/en/cart",
    "/us/en/cart%2f%2fexample.com",
    "us/en/cart",
    "//[",
    "",
  ])("rejects a value that is not a local path: %s", (value) => {
    expect(resolveLocalPath(value)).toBeNull();
  });

  it.each([null, undefined, []])("rejects %s", (value) => {
    expect(resolveLocalPath(value)).toBeNull();
  });
});
