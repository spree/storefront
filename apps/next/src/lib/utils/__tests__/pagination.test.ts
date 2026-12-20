import { describe, expect, it } from "vitest";
import { pagedUrl, parsePageParam } from "@/lib/utils/pagination";

describe("parsePageParam", () => {
  it.each([
    [undefined, 1],
    [null, 1],
    ["", 1],
    ["2", 2],
    [["3", "4"], 3],
    ["0", 1],
    ["-2", 1],
    ["abc", 1],
    ["99999999999999999999", 1],
  ])("reads %j as page %i", (value, page) => {
    expect(parsePageParam(value)).toBe(page);
  });
});

describe("pagedUrl", () => {
  it("leaves the page parameter off page 1", () => {
    expect(pagedUrl("/us/en/c/men.md", 1)).toBe("/us/en/c/men.md");
  });

  it("adds the page after the other parameters, skipping empty ones", () => {
    expect(
      pagedUrl("/us/en/products.md", 3, { q: "red & blue", sort: undefined }),
    ).toBe("/us/en/products.md?q=red+%26+blue&page=3");
  });
});
