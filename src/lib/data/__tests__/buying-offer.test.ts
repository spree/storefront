import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BuyingCompany } from "@/lib/companies";

const mocks = vi.hoisted(() => ({
  note: undefined as string | undefined,
  held: null as BuyingCompany | null,
  actable: vi.fn(),
  choices: vi.fn(),
}));

vi.mock("@/lib/spree", () => ({
  getBuyingNote: async () => mocks.note,
  getBuyingCompany: async () => mocks.held,
}));
vi.mock("../companies", () => ({ getActableCompanies: mocks.actable }));
vi.mock("../buying-for", () => ({ getBuyingChoices: mocks.choices }));

import { getBuyingOffer } from "../buying-offer";

const company = (id: string, status = "active") => ({
  id,
  name: `Name of ${id}`,
  status,
  ancestors: [],
  parent_id: null,
  permissions: ["write_company_carts"],
});
const actable = (...data: ReturnType<typeof company>[]) =>
  mocks.actable.mockResolvedValue({ success: true, data });
const choices = (ids: string[]) => ({
  companies: ids.map((id) => ({ id, name: `Name of ${id}`, depth: 0 })),
  impliedCompanyId: ids.length === 1 ? ids[0] : null,
  personal: ids.length !== 1,
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.note = "comp_1";
  mocks.held = null;
});

describe("a buyer with one company", () => {
  it("gets its current name for one request", async () => {
    actable(company("comp_1"));
    expect(await getBuyingOffer()).toEqual({
      kind: "name",
      name: "Name of comp_1",
    });
    expect(mocks.actable).toHaveBeenCalledOnce();
    expect(mocks.choices).not.toHaveBeenCalled();
  });

  it.each(["pending", "suspended", "closed"])(
    "is told nothing while it is %s",
    async (status) => {
      actable(company("comp_1", status));
      expect(await getBuyingOffer()).toBeNull();
      expect(mocks.choices).not.toHaveBeenCalled();
    },
  );

  it("is told nothing when Spree can't be asked", async () => {
    mocks.actable.mockResolvedValue({ success: false, reason: "error" });
    expect(await getBuyingOffer()).toBeNull();
  });

  it("gets the choice as soon as there is a second one", async () => {
    actable(company("comp_1"), company("comp_2"));
    mocks.choices.mockResolvedValue(choices(["comp_1", "comp_2"]));
    expect(await getBuyingOffer()).toMatchObject({
      kind: "choice",
      companyId: null,
      outdated: true,
    });
  });

  it("has the cart checked when another company took its place", async () => {
    actable(company("comp_2"));
    mocks.choices.mockResolvedValue(choices(["comp_2"]));
    expect(await getBuyingOffer()).toMatchObject({
      kind: "choice",
      companyId: null,
      outdated: true,
    });
  });

  it("can let go of a cart for a company they lost", async () => {
    mocks.held = { id: "comp_2", refused: true };
    mocks.choices.mockResolvedValue(choices(["comp_1"]));
    expect(await getBuyingOffer()).toMatchObject({
      kind: "choice",
      companyId: null,
      outdated: false,
    });
  });
});

describe("a buyer with a choice", () => {
  beforeEach(() => {
    mocks.note = "choice";
  });

  it("gets it, with the company the page is for", async () => {
    mocks.held = { id: "comp_2", refused: false };
    mocks.choices.mockResolvedValue(choices(["comp_1", "comp_2"]));
    expect(await getBuyingOffer()).toMatchObject({
      kind: "choice",
      companyId: "comp_2",
      outdated: false,
    });
    expect(mocks.actable).not.toHaveBeenCalled();
  });

  it("gets the name of the one that is left", async () => {
    mocks.choices.mockResolvedValue(choices(["comp_1"]));
    expect(await getBuyingOffer()).toEqual({
      kind: "name",
      name: "Name of comp_1",
    });
  });
});

it.each([undefined, "none", "member"])(
  "asks nothing about someone noted as %s",
  async (note) => {
    mocks.note = note;
    expect(await getBuyingOffer()).toBeNull();
    expect(mocks.actable).not.toHaveBeenCalled();
    expect(mocks.choices).not.toHaveBeenCalled();
  },
);
