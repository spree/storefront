import type { Address, Cart } from "@spree/sdk";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type Ref, useImperativeHandle, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { submitPayment } = vi.hoisted(() => ({ submitPayment: vi.fn() }));

vi.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string) =>
    `${namespace}.${key}`,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/us/en/checkout/cart_1",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/contexts/StoreContext", () => ({
  useStore: () => ({ companyRegistration: true, supportEmail: null }),
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { email: "cleo@example.com" }, loading: false }),
}));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => ({ cart: null }) }));
vi.mock("@/contexts/CheckoutContext", () => ({
  useCheckout: () => ({ setSummaryContent: vi.fn(), setSummaryTotal: vi.fn() }),
}));

// Keeps the addresses it was opened with, as the real one does.
vi.mock("@/components/checkout/AddressSection", () => ({
  AddressSection: ({
    selectableAddresses,
  }: {
    selectableAddresses: Address[];
  }) => {
    const [opened] = useState(selectableAddresses);
    return (
      <p data-testid="addresses">
        {opened.map(({ address1 }) => address1).join()}
      </p>
    );
  },
}));
vi.mock("@/components/checkout/DeliveryMethodSection", () => ({
  DeliveryMethodSection: () => null,
}));
vi.mock("../[id]/CheckoutSidebar", () => ({ CheckoutSidebar: () => null }));
vi.mock("@/components/checkout/PaymentSection", () => ({
  PaymentSection: ({ ref }: { ref: Ref<{ submit: () => void }> }) => {
    useImperativeHandle(ref, () => ({ submit: submitPayment }));
    return null;
  },
}));

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/data/addresses", () => ({ updateAddress: vi.fn() }));
vi.mock("@/lib/data/buying-for", () => ({
  getBuyingChoices: vi.fn(),
  setCartCompany: vi.fn(),
}));
vi.mock("@/lib/data/companies", () => ({
  adoptSoleStandingCompany: vi.fn().mockResolvedValue(null),
  getCartAddresses: vi.fn(),
}));
vi.mock("@/lib/data/cookies", () => ({ isAuthenticated: vi.fn() }));
vi.mock("@/lib/data/countries", () => ({ getCountry: vi.fn() }));
vi.mock("@/lib/data/markets", () => ({
  getMarketCountries: vi.fn(),
  resolveMarket: vi.fn(),
}));
vi.mock("@/lib/data/payment", () => ({
  completeCheckoutOrder: vi.fn(),
  completeCheckoutPaymentSession: vi.fn(),
}));
vi.mock("@/lib/data/checkout", () => ({
  applyCode: vi.fn(),
  getCheckoutOrder: vi.fn(),
  getCheckoutOrderFields: vi.fn(),
  removeDiscountCode: vi.fn(),
  removeGiftCard: vi.fn(),
  selectDeliveryRate: vi.fn(),
  updateCartCustomFields: vi.fn(),
  updateCartPoNumber: vi.fn(),
  updateOrderAddresses: vi.fn(),
}));

import type { BuyingChoices } from "@/lib/companies";
import { getBuyingChoices, setCartCompany } from "@/lib/data/buying-for";
import { getCheckoutOrder } from "@/lib/data/checkout";
import { getCartAddresses } from "@/lib/data/companies";
import { CheckoutPageContent } from "../[id]/CheckoutPageContent";

const BAKERY = { id: "comp_bakery", name: "Bakery", depth: 0 };
const CAFE = { id: "comp_cafe", name: "Cafe", depth: 0 };
const CHOICES: BuyingChoices = {
  companies: [BAKERY, CAFE],
  impliedCompanyId: null,
  personal: true,
};

const cartFor = (company_id: string | null, fields: Partial<Cart> = {}) =>
  ({
    id: "cart_1",
    company_id,
    company_name: null,
    po_number: null,
    po_number_required: false,
    email: "cleo@example.com",
    total: "20.00",
    currency: "USD",
    items: [{ id: "li_1", quantity: 1 }],
    fulfillments: [],
    requirements: [],
    ...fields,
  }) as unknown as Cart;

const site = (address1: string) => ({ id: address1, address1 }) as Address;

function renderCheckout(
  cart: Cart,
  buyingChoices: BuyingChoices | null = CHOICES,
) {
  render(
    <CheckoutPageContent
      cartId="cart_1"
      urlCountry="us"
      initialData={{
        cart,
        countries: [],
        isAuthenticated: true,
        selectableAddresses: [site("1 Oven Street")],
        buyingChoices,
        orderFields: { definitions: [], values: {}, failed: false },
      }}
    />,
  );
}

const picker = () => screen.getByRole("combobox", { name: "buyingFor.title" });
const pay = () =>
  userEvent.click(screen.getByRole("button", { name: /payNow/ }));

describe("CheckoutPageContent, who the order is for", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("starts over with the chosen company's addresses and purchase order", async () => {
    vi.mocked(setCartCompany).mockResolvedValue({
      success: true,
      cart: cartFor("comp_cafe"),
    });
    vi.mocked(getCartAddresses).mockResolvedValue([site("2 Espresso Lane")]);
    renderCheckout(cartFor("comp_bakery", { po_number: "PO-1" }));
    expect(screen.getByRole("textbox")).toHaveValue("PO-1");

    await userEvent.selectOptions(picker(), "Cafe");

    expect(setCartCompany).toHaveBeenCalledWith("cart_1", "comp_cafe");
    await waitFor(() => expect(picker()).toHaveValue("comp_cafe"));
    expect(screen.getByTestId("addresses")).toHaveTextContent(
      "2 Espresso Lane",
    );
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  it("names no company for a personal purchase, which has no purchase order", async () => {
    vi.mocked(setCartCompany).mockResolvedValue({
      success: true,
      cart: cartFor(null),
    });
    vi.mocked(getCartAddresses).mockResolvedValue([]);
    renderCheckout(cartFor("comp_bakery"));

    await userEvent.selectOptions(picker(), "buyingFor.myself");

    expect(setCartCompany).toHaveBeenCalledWith("cart_1", null);
    await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
  });

  it("keeps the cart when the company is refused, and reads the list again", async () => {
    vi.mocked(setCartCompany).mockResolvedValue({
      success: false,
      unavailable: true,
      error: "Company is invalid",
    });
    vi.mocked(getBuyingChoices).mockResolvedValue({
      ...CHOICES,
      companies: [BAKERY],
    });
    renderCheckout(cartFor("comp_bakery"));

    await userEvent.selectOptions(picker(), "Cafe");

    expect(await screen.findByText("buyingFor.unavailable")).toBeVisible();
    expect(picker()).toHaveValue("comp_bakery");
    expect(screen.queryByRole("option", { name: "Cafe" })).toBeNull();
  });

  it("charges nothing until a store for companies knows which one", async () => {
    const choices = { ...CHOICES, personal: false };
    vi.mocked(getCheckoutOrder).mockResolvedValue(cartFor(null));
    vi.mocked(getBuyingChoices).mockResolvedValue(choices);
    renderCheckout(cartFor(null), choices);

    expect(screen.getByRole("alert")).toHaveTextContent("selection.title");
    expect(picker()).toBeInvalid();
    await pay();

    await waitFor(() => expect(getCheckoutOrder).toHaveBeenCalled());
    expect(submitPayment).not.toHaveBeenCalled();
  });

  it("shows a change from another tab instead of paying for it", async () => {
    vi.mocked(getCheckoutOrder).mockResolvedValue(cartFor("comp_cafe"));
    vi.mocked(getCartAddresses).mockResolvedValue([site("2 Espresso Lane")]);
    renderCheckout(cartFor("comp_bakery"));

    await pay();

    expect(await screen.findByText("buyingFor.changedElsewhere")).toBeVisible();
    expect(picker()).toHaveValue("comp_cafe");
    expect(submitPayment).not.toHaveBeenCalled();
  });

  it("puts a lost company's requirement beside the picker", async () => {
    const lost = cartFor("comp_gone", {
      requirements: [
        {
          step: "address",
          field: "company",
          code: "company_unavailable",
          message: "Remove it or choose another company",
        },
      ],
    });
    vi.mocked(getCheckoutOrder).mockResolvedValue(lost);
    renderCheckout(lost);

    expect(picker()).toHaveValue("");
    await pay();

    expect(
      await screen.findByText("Remove it or choose another company"),
    ).toBeVisible();
    // Said once: the error takes the place of the picker's own hint.
    expect(screen.queryByText("buyingFor.lost")).toBeNull();
    expect(picker()).toHaveAccessibleDescription(
      "Remove it or choose another company",
    );
    expect(submitPayment).not.toHaveBeenCalled();
  });

  it("shows nothing to someone who buys only for themselves", () => {
    renderCheckout(cartFor(null), {
      companies: [],
      impliedCompanyId: null,
      personal: true,
    });
    expect(screen.queryByText("buyingFor.title")).toBeNull();
  });
});
