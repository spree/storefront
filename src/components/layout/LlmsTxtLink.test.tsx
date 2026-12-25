import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const useSelectedLayoutSegment = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useSelectedLayoutSegment }));

import { LlmsTxtLink } from "./LlmsTxtLink";

describe("LlmsTxtLink", () => {
  it("links storefront pages to /llms.txt", () => {
    useSelectedLayoutSegment.mockReturnValue("(storefront)");

    expect(renderToStaticMarkup(<LlmsTxtLink />)).toBe(
      '<link rel="describedby" href="/llms.txt" type="text/plain"/>',
    );
  });

  it.each(["(checkout)", "(wholesale)", null])(
    "renders nothing under %s",
    (segment) => {
      useSelectedLayoutSegment.mockReturnValue(segment);

      expect(renderToStaticMarkup(<LlmsTxtLink />)).toBe("");
    },
  );
});
