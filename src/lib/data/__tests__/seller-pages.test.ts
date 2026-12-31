import { beforeEach, describe, expect, it, vi } from "vitest";

const { calls, getStore, latest, updateTag } = vi.hoisted(() => ({
  calls: [] as string[],
  getStore: vi.fn(),
  latest: vi.fn(),
  updateTag: vi.fn(),
}));

vi.mock("@/lib/data/store", () => ({ getStore }));
vi.mock("@/lib/spree", () => ({
  getLocaleOptions: async () => ({ locale: "de", country: "DE" }),
}));
vi.mock("@/lib/spree/seller-pages", () => ({ latestSellerPages: latest }));
vi.mock("next/cache", () => ({ updateTag }));
vi.mock("next/server", () => ({
  connection: async () => {
    calls.push("connection");
  },
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    calls.push("notFound");
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import {
  applySellerPagesChange,
  requireSellerPages,
} from "@/lib/data/seller-pages";

/** What `getStore` returns when the store can't be read. */
const UNREADABLE = { id: "", seller_pages: false };

function store(seller_pages: boolean) {
  return { id: "store_1", seller_pages };
}

beforeEach(() => {
  vi.resetAllMocks();
  calls.length = 0;
});

describe("requireSellerPages", () => {
  it("lets a store that shows sellers through, without waiting for a request", async () => {
    getStore.mockResolvedValue(store(true));

    await requireSellerPages("de");

    expect(getStore).toHaveBeenCalledWith("de");
    expect(calls).toEqual([]);
    expect(latest).not.toHaveBeenCalled();
  });

  it.each([
    ["turned them off", store(false), false],
    ["can't be read", UNREADABLE, null],
  ])(
    "answers 404, never prerendered, when the store %s",
    async (_, cached, answer) => {
      getStore.mockResolvedValue(cached);
      latest.mockResolvedValue(answer);

      await expect(requireSellerPages("de")).rejects.toThrow("NEXT_NOT_FOUND");
      expect(calls).toEqual(["connection", "notFound"]);
    },
  );

  it("lets through what the proxy already knows is turned on", async () => {
    getStore.mockResolvedValue(store(false));
    latest.mockResolvedValue(true);

    await requireSellerPages("de");

    expect(calls).toEqual(["connection"]);
  });
});

describe("applySellerPagesChange", () => {
  it.each([
    ["turned them on", store(false), [true, true], true],
    ["turned them off", store(true), [false, false], true],
    ["did not change", store(true), [true], false],
    ["has only an outdated answer", store(true), [false, true], false],
    ["can't be asked", store(true), [null], false],
    ["can't confirm an outdated answer", store(true), [false, null], false],
    ["could not be read before", UNREADABLE, [true], false],
  ])("when the store %s", async (_, cached, answers, cleared) => {
    getStore.mockResolvedValue(cached);
    for (const answer of answers) latest.mockResolvedValueOnce(answer);

    await expect(applySellerPagesChange()).resolves.toBe(cleared);

    // The language of the page on screen, which has a cached store of its own.
    expect(getStore).toHaveBeenCalledWith("de");
    expect(updateTag.mock.calls).toEqual(cleared ? [["store"]] : []);
  });
});
