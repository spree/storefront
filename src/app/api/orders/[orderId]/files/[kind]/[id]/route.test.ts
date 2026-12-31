import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/spree/auth-helpers", () => ({
  withAuthRefresh: (request: (options: object) => unknown) =>
    request({ token: "jwt" }),
}));
vi.mock("@/lib/spree/config", () => ({
  getConfig: () => ({
    baseUrl: "https://spree.example.com",
    publishableKey: "pk",
  }),
}));
vi.mock("@/lib/spree", () => import("@/lib/spree/private-file"));

import { GET } from "./route";

const fetchMock = vi.fn();

function get(query = "") {
  return GET(
    new NextRequest(
      `https://shop.example.com/api/orders/or_1/files/documents/odoc_1${query}`,
    ),
    {
      params: Promise.resolve({
        orderId: "or_1",
        kind: "documents",
        id: "odoc_1",
      }),
    },
  );
}

describe("order file download", () => {
  beforeEach(() => {
    fetchMock.mockReset().mockImplementation(async () => new Response("pdf"));
    vi.stubGlobal("fetch", fetchMock);
  });

  it.each([
    ["", "orders/or_1"],
    ["?company=comp_1", "companies/comp_1/orders/or_1"],
  ])("reads the file with %j from %s", async (query, path) => {
    expect((await get(query)).status).toBe(200);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `https://spree.example.com/api/v3/store/${path}/documents/odoc_1/download`,
    );
  });

  it.each(["?company=", "?company=../customer", "?company=a%2Fb"])(
    "asks Spree nothing for %s",
    async (query) => {
      expect((await get(query)).status).toBe(404);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );
});
