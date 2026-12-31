import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cart: null as { company_id: string | null; company_name: null } | null,
  noteNewChoice: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/data/buying-for", () => ({
  noteNewChoice: mocks.noteNewChoice,
}));
vi.mock("@/contexts/CartContext", () => ({
  useCart: () => ({
    cart: mocks.cart,
    cartKnown: true,
    buyingCompanyId: null,
    updating: false,
    buyFor: vi.fn(),
  }),
}));

import { BuyingForPicker } from "../BuyingForPicker";

const acme = { id: "comp_1", name: "Acme", depth: 0 };
const two = {
  companies: [acme, { id: "comp_2", name: "Cafe", depth: 0 }],
  impliedCompanyId: null,
  personal: true,
};
const props = { companyId: null, outdated: false, variant: "header" as const };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cart = null;
  mocks.noteNewChoice.mockResolvedValue(undefined);
});

describe("BuyingForPicker", () => {
  it("has the note brought up to date once, by the bar and not the menu", () => {
    const { rerender } = render(<BuyingForPicker {...props} choices={two} />);
    expect(mocks.noteNewChoice).not.toHaveBeenCalled();
    rerender(
      <BuyingForPicker {...props} choices={two} variant="menu" outdated />,
    );
    expect(mocks.noteNewChoice).not.toHaveBeenCalled();
    rerender(<BuyingForPicker {...props} choices={two} outdated />);
    rerender(<BuyingForPicker {...props} choices={{ ...two }} outdated />);
    expect(mocks.noteNewChoice).toHaveBeenCalledOnce();
  });

  it("becomes the name once the cart lets go of a lost company", () => {
    const one = {
      companies: [acme],
      impliedCompanyId: "comp_1",
      personal: false,
    };
    mocks.cart = { company_id: "gone", company_name: null };
    const { rerender } = render(<BuyingForPicker {...props} choices={one} />);
    expect(screen.getByRole("combobox")).toBeInTheDocument();
    mocks.cart = { company_id: "comp_1", company_name: null };
    rerender(<BuyingForPicker {...props} choices={{ ...one }} />);
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByText("Acme")).toBeInTheDocument();
  });
});
