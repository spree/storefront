import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@/lib/spree/auth-helpers", () => ({
  getAuthOptions: async () => ({ token: "jwt" }),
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
const get = (companyId: string, id: string) =>
  GET(new NextRequest("https://shop.example.com/api/companies"), {
    params: Promise.resolve({ companyId, id }),
  });

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => new Response("pdf"));
  vi.stubGlobal("fetch", fetchMock);
});

it("streams a certificate's document from Spree", async () => {
  expect((await get("comp_1", "txec_1")).status).toBe(200);
  expect(fetchMock.mock.calls[0]?.[0]).toBe(
    "https://spree.example.com/api/v3/store/companies/comp_1/tax_exemption_certificates/txec_1/download",
  );
});

it.each([
  ["../customer", "txec_1"],
  ["comp_1", "a/b"],
])("asks Spree nothing for %s and %s", async (companyId, id) => {
  expect((await get(companyId, id)).status).toBe(404);
  expect(fetchMock).not.toHaveBeenCalled();
});
