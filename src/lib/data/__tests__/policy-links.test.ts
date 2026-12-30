import type { Policy } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listPolicies, connection, access } = vi.hoisted(() => ({
  access: { closed: false, token: undefined as string | undefined },
  listPolicies: vi.fn(),
  connection: vi.fn(),
}));

vi.mock("@/lib/data/policies", () => ({ listPolicies }));
vi.mock("@/lib/data/storefront-access", () => ({
  isCatalogClosedToVisitor: async () => access.closed,
  getSharedReadToken: async () => access.token,
}));
vi.mock("next/server", () => ({ connection }));

import { getPolicyLinks } from "@/lib/data/policy-links";

function policy(overrides: Partial<Policy>): Policy {
  return {
    id: "pol_1",
    name: "Privacy Policy",
    slug: "privacy-policy",
    body: "Body",
    body_html: "<p>Body</p>",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("getPolicyLinks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    access.closed = false;
    access.token = undefined;
  });

  it("asks nothing for a guest of a store that requires sign-in", async () => {
    access.closed = true;

    await expect(getPolicyLinks("us", "en")).resolves.toEqual([]);
    expect(listPolicies).not.toHaveBeenCalled();
  });

  it("reads as the customer in a store that requires sign-in", async () => {
    access.token = "jwt";
    listPolicies.mockResolvedValue([]);

    await getPolicyLinks("us", "en");

    expect(listPolicies).toHaveBeenCalledWith(expect.anything(), "jwt");
  });

  it("asks the Store API for the page's market and language, after the request starts", async () => {
    listPolicies.mockResolvedValue([]);

    await getPolicyLinks("de", "de");

    expect(connection).toHaveBeenCalled();
    expect(listPolicies).toHaveBeenCalledWith(
      { locale: "de", country: "DE" },
      undefined,
    );
  });

  it("keeps the Store API's order and only the fields a link needs", async () => {
    listPolicies.mockResolvedValue([
      policy({ id: "pol_b", name: "Impressum", slug: "impressum" }),
      policy({ id: "pol_a", name: "Versand", slug: "versand" }),
    ]);

    await expect(getPolicyLinks("de", "de")).resolves.toEqual([
      { id: "pol_b", name: "Impressum", slug: "impressum" },
      { id: "pol_a", name: "Versand", slug: "versand" },
    ]);
  });

  it("skips a policy it cannot link to", async () => {
    listPolicies.mockResolvedValue([
      policy({ id: "pol_a", name: "No slug", slug: "" }),
      policy({ id: "pol_b", name: "", slug: "no-name" }),
      policy({ id: "pol_c", name: "Returns", slug: "returns" }),
    ]);

    await expect(getPolicyLinks("us", "en")).resolves.toEqual([
      { id: "pol_c", name: "Returns", slug: "returns" },
    ]);
  });

  it("renders no links, instead of failing the page, when the Store API fails", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const error = new TypeError("fetch failed");
    listPolicies.mockRejectedValue(error);

    await expect(getPolicyLinks("us", "en")).resolves.toEqual([]);
    expect(consoleError).toHaveBeenCalledWith(
      "Failed to load policy links",
      error,
    );
  });
});
