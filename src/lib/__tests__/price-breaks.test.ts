import type { PriceBreak } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import { orderableBreaks, reachedBreak } from "@/lib/price-breaks";
import { NO_QUANTITY_RULE, type QuantityRule } from "@/lib/quantity-rules";

const ladder = (steps: Record<number, string>): PriceBreak[] =>
  Object.entries(steps).map(([quantity, amount]) => ({
    min_quantity: Number(quantity),
    amount,
    currency: "USD",
  }));
const LADDER = ladder({ 24: "18.00", 48: "16.00" });

describe("orderableBreaks", () => {
  it.each([null, undefined, []])("shows nothing for %j", (breaks) => {
    expect(orderableBreaks(breaks, NO_QUANTITY_RULE)).toEqual([]);
  });

  it("shows every step of a variant sold in any quantity", () => {
    expect(orderableBreaks(LADDER, NO_QUANTITY_RULE)).toEqual(LADDER);
  });

  it.each<{
    name: string;
    rule: QuantityRule;
    expected: Record<number, string>;
  }>([
    {
      name: "leaves out steps below the minimum",
      rule: { minimum: 48, multiple: 24 },
      expected: { 48: "16.00" },
    },
    {
      name: "starts at the minimum when it falls within a step",
      rule: { minimum: 36, multiple: 1 },
      expected: { 36: "18.00", 48: "16.00" },
    },
    {
      name: "keeps the last step below a minimum past the whole ladder",
      rule: { minimum: 100, multiple: 1 },
      expected: { 100: "16.00" },
    },
    {
      name: "moves a step to the first pack that reaches it",
      rule: { minimum: 1, multiple: 10 },
      expected: { 30: "18.00", 50: "16.00" },
    },
    {
      name: "leaves out a step no pack size stops at",
      rule: { minimum: 1, multiple: 50 },
      expected: { 50: "16.00" },
    },
  ])("$name", ({ rule, expected }) => {
    expect(orderableBreaks(LADDER, rule)).toEqual(ladder(expected));
  });

  it("keeps a step that costs more than the one before it", () => {
    const rising = ladder({ 10: "15.00", 100: "17.00" });
    expect(orderableBreaks(rising, NO_QUANTITY_RULE)).toEqual(rising);
  });
});

describe("reachedBreak", () => {
  it.each([
    [23, undefined],
    [24, 24],
    [47, 24],
    [480, 48],
  ])("a line of %i reaches %s", (quantity, expected) => {
    expect(reachedBreak(LADDER, quantity)?.min_quantity).toBe(expected);
  });
});
