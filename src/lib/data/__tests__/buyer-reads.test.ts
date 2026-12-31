import { expect, it, vi } from "vitest";

const cacheLife = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ cacheLife }));
vi.mock("@/lib/spree", () => ({ getBuyingCompanyId: vi.fn() }));

import { readForBuyer } from "../buyer-reads";

const buyer = { token: "jwt", company: "comp_1" };
const refusal = Object.assign(new Error("Refused"), {
  code: "company_not_active",
});

it("says which company the answer is for", async () => {
  const read = vi.fn().mockResolvedValue({ data: ["A"] });
  expect(await readForBuyer(buyer, "catalog", read)).toEqual({
    data: ["A"],
    forCompany: "comp_1",
  });
  expect(read).toHaveBeenCalledExactlyOnceWith(buyer);
});

it("names no company when Spree refuses it", async () => {
  const read = vi
    .fn()
    .mockRejectedValueOnce(refusal)
    .mockResolvedValue({ data: ["B"] });
  expect(await readForBuyer(buyer, "catalog", read)).toEqual({
    data: ["B"],
  });
  expect(read).toHaveBeenLastCalledWith({ token: "jwt" });
  expect(cacheLife).toHaveBeenLastCalledWith("seconds");
});

it("passes on any other failure", async () => {
  const read = vi.fn().mockRejectedValue(new Error("Outage"));
  await expect(readForBuyer(buyer, "catalog", read)).rejects.toThrow("Outage");
  expect(read).toHaveBeenCalledOnce();
});
