import type { GiftCard } from "@spree/sdk";
import {
  type BoundFunctions,
  type queries,
  render,
  screen,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { GiftCardList } from "@/components/account/GiftCardList";
import messages from "../../../../messages/en.json";

// `active` and `expired` as the API sends them for each status.
function giftCard(
  status: GiftCard["status"],
  used: string,
  remaining: string,
): GiftCard {
  return {
    id: `gc_${status}`,
    code: status.toUpperCase(),
    status,
    active: status === "active",
    expired: status === "expired",
    currency: "USD",
    amount: "50.0",
    amount_used: used,
    amount_authorized: "0.0",
    amount_remaining: remaining,
    display_amount: "$50.00",
    display_amount_used: `$${Number(used).toFixed(2)}`,
    display_amount_remaining: `$${Number(remaining).toFixed(2)}`,
    expires_at: null,
    redeemed_at: null,
  } satisfies GiftCard;
}

function renderList(cards: GiftCard[]): void {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <GiftCardList cards={cards} />
    </NextIntlClientProvider>,
  );
}

function section(heading: string): BoundFunctions<typeof queries> {
  const title = screen.getByRole("heading", { name: heading });
  return within(title.parentElement as HTMLElement);
}

describe("GiftCardList", () => {
  it("lists a partly used card as active, with what is left on it", () => {
    renderList([
      giftCard("active", "0.0", "50.0"),
      giftCard("partially_redeemed", "20.0", "30.0"),
    ]);

    const active = section("Active Gift Cards (2)");
    expect(active.getByText("PARTIALLY_REDEEMED")).toBeInTheDocument();
    expect(active.getByText("$30.00")).toBeInTheDocument();
    expect(screen.queryByText(/Expired \/ Redeemed/)).not.toBeInTheDocument();
  });

  it("keeps fully used, expired and canceled cards out of the active list", () => {
    renderList([
      giftCard("redeemed", "50.0", "0.0"),
      giftCard("expired", "20.0", "30.0"),
      giftCard("canceled", "0.0", "50.0"),
    ]);

    const inactive = section("Expired / Redeemed (3)");
    for (const code of ["REDEEMED", "EXPIRED", "CANCELED"]) {
      expect(inactive.getByText(code)).toBeInTheDocument();
    }
    expect(screen.queryByText(/Active Gift Cards/)).not.toBeInTheDocument();
  });
});
