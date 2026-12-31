import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BuyingCompany } from "@/lib/companies";

const mocks = vi.hoisted(() => ({
  held: null as BuyingCompany | null,
  note: "choice" as string | undefined,
  token: "jwt" as string | undefined,
  list: vi.fn(),
  set: vi.fn(),
}));

vi.mock("@/lib/spree", () => ({
  getClient: () => ({ products: { list: mocks.list } }),
  getLiveAccessToken: async () => mocks.token,
  getBuyingCompany: async () => mocks.held,
  getBuyingNote: async () => mocks.note,
  setBuyingCompany: mocks.set,
}));

import { dropRefusedCompany, followCart } from "../buying-company";

const refuse = () =>
  mocks.list.mockRejectedValue(
    new SpreeError(
      { error: { code: "company_not_permitted", message: "No" } },
      403,
    ),
  );
const cart = (company_id: string | null) => Promise.resolve({ company_id });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.held = { id: "comp_1", refused: false };
  mocks.note = "choice";
  mocks.token = "jwt";
  mocks.list.mockResolvedValue({ data: [] });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("followCart", () => {
  it("writes only a change, which renders the page again", async () => {
    await followCart({ company_id: "comp_1" });
    expect(mocks.set).not.toHaveBeenCalled();
    await followCart({ company_id: "comp_2" });
    expect(mocks.set).toHaveBeenCalledWith({ id: "comp_2", refused: false });
  });
});

describe("dropRefusedCompany", () => {
  it("asks nothing for a customer who chose no company", async () => {
    mocks.held = null;
    expect(await dropRefusedCompany(cart(null))).toBe(false);
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("tells the customer once", async () => {
    refuse();
    expect(await dropRefusedCompany(cart("comp_1"))).toBe(true);
    expect(mocks.set).toHaveBeenCalledWith({ id: "comp_1", refused: true });

    mocks.held = { id: "comp_1", refused: true };
    mocks.set.mockClear();
    expect(await dropRefusedCompany(cart("comp_1"))).toBe(false);
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("uses the company again once Spree takes it", async () => {
    mocks.held = { id: "comp_1", refused: true };
    expect(await dropRefusedCompany(cart("comp_1"))).toBe(false);
    expect(mocks.set).toHaveBeenCalledWith({ id: "comp_1", refused: false });
  });

  it("says nothing of a company the cart is no longer for", async () => {
    refuse();
    expect(await dropRefusedCompany(cart("comp_2"))).toBe(false);
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("takes an outage or an expired session for no refusal", async () => {
    mocks.list.mockRejectedValue(new Error("down"));
    expect(await dropRefusedCompany(cart("comp_1"))).toBe(false);
    refuse();
    mocks.token = undefined;
    expect(await dropRefusedCompany(cart("comp_1"))).toBe(false);
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("does not hold the cart up while the catalog stalls", async () => {
    vi.useFakeTimers();
    try {
      mocks.list.mockReturnValue(new Promise(() => {}));
      const dropped = dropRefusedCompany(cart("comp_1"));
      await vi.advanceTimersByTimeAsync(3_000);
      expect(await dropped).toBe(false);
      expect(mocks.set).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps a refusal while Spree can't be asked, so it is not told again", async () => {
    mocks.held = { id: "comp_1", refused: true };
    mocks.list.mockRejectedValue(new Error("down"));
    expect(await dropRefusedCompany(cart("comp_1"))).toBe(false);
    mocks.token = undefined;
    expect(await dropRefusedCompany(cart("comp_1"))).toBe(false);
    expect(mocks.set).not.toHaveBeenCalled();
  });
});
