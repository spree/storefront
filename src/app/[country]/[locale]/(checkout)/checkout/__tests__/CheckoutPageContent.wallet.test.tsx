import type { Cart } from "@spree/sdk";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type Ref, useImperativeHandle } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { push, submitPayment, flushAddress } = vi.hoisted(() => ({
  push: vi.fn(),
  submitPayment: vi.fn(),
  flushAddress: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${Object.values(values).join(",")}` : key,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/us/en/checkout/cart_1",
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/components/checkout/ExpressCheckoutButton", () => ({
  ExpressCheckoutButton: (props: { onAddressWrite?: () => void }) => (
    <button type="button" onClick={props.onAddressWrite}>
      wallet writes address
    </button>
  ),
}));
vi.mock("@/lib/utils/express-checkout", () => ({
  canOfferExpressCheckout: () => true,
}));

vi.mock("@/contexts/StoreContext", () => ({
  useStore: () => ({ companyRegistration: true, supportEmail: null }),
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { email: "shopper@example.com" }, loading: false }),
}));
vi.mock("@/contexts/CartContext", () => ({
  useCart: () => ({ cart: null }),
}));
vi.mock("@/contexts/CheckoutContext", () => ({
  useCheckout: () => ({ setSummaryContent: vi.fn(), setSummaryTotal: vi.fn() }),
}));

vi.mock("@/components/checkout/AddressSection", () => ({
  AddressSection: ({ ref }: { ref: Ref<{ flush: typeof flushAddress }> }) => {
    useImperativeHandle(ref, () => ({ flush: flushAddress }));
    return null;
  },
}));
vi.mock("@/components/checkout/DeliveryMethodSection", () => ({
  DeliveryMethodSection: () => null,
}));
vi.mock("@/components/policy/PolicyConsent", () => ({
  PolicyConsent: ({
    onCheckedChange,
  }: {
    onCheckedChange: (checked: boolean) => void;
  }) => (
    <button type="button" onClick={() => onCheckedChange(true)}>
      consent
    </button>
  ),
}));
vi.mock("../[id]/CheckoutSidebar", () => ({ CheckoutSidebar: () => null }));
vi.mock("@/components/checkout/PaymentSection", () => ({
  // Its payment is refused, so Pay now can be pressed again.
  PaymentSection: ({
    ref,
    setProcessing,
  }: {
    ref: Ref<{ submit: () => Promise<void> }>;
    setProcessing: (processing: boolean) => void;
  }) => {
    useImperativeHandle(ref, () => ({
      submit: async () => {
        submitPayment();
        setProcessing(false);
      },
    }));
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
  adoptSoleStandingCompany: vi.fn(),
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

import { getCheckoutOrder } from "@/lib/data/checkout";
import { CheckoutPageContent } from "../[id]/CheckoutPageContent";

const cart = {
  id: "cart_1",
  email: "guest@example.com",
  total: "20.00",
  currency: "USD",
  current_step: "payment",
  items: [{ id: "li_1", quantity: 1 }],
  fulfillments: [],
  requirements: [],
} as unknown as Cart;

const walletCart = {
  ...cart,
  shipping_address: { address1: "TBD", quick_checkout: true },
} as unknown as Cart;

function renderCheckout(shown: Cart) {
  render(
    <CheckoutPageContent
      cartId="cart_1"
      urlCountry="us"
      initialData={{
        cart: shown,
        countries: [],
        isAuthenticated: false,
        selectableAddresses: [],
        buyingChoices: null,
        orderFields: { definitions: [], values: {}, failed: false },
      }}
    />,
  );
}

async function press(name: string) {
  await userEvent.click(screen.getByRole("button", { name }));
}

describe("CheckoutPageContent after a wallet wrote its address", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
    vi.mocked(getCheckoutOrder).mockResolvedValue(cart);
    renderCheckout(cart);
  });

  it("has the form check the server's cart until its address is back", async () => {
    const read: unknown[] = [];
    let result: { error?: string } = { error: "refused" };
    flushAddress.mockImplementation(async (readCart?: () => unknown) => {
      read.push(await readCart?.());
      return result;
    });
    await press("wallet writes address");
    await press("consent");
    vi.mocked(getCheckoutOrder).mockResolvedValueOnce(walletCart);
    await press("payNow");
    expect(await screen.findByText("refused")).toBeVisible();
    expect(getCheckoutOrder).toHaveBeenCalledWith("cart_1");
    expect(submitPayment).not.toHaveBeenCalled();

    result = {};
    vi.mocked(getCheckoutOrder).mockResolvedValueOnce(walletCart);
    await press("payNow");
    await waitFor(() => expect(submitPayment).toHaveBeenCalledOnce());
    await press("payNow");
    await waitFor(() => expect(submitPayment).toHaveBeenCalledTimes(2));

    expect(read).toEqual([walletCart, walletCart, undefined]);
  });

  it("does not pay when a wallet writes while Pay now is running", async () => {
    let settle: (value: object) => void = () => {};
    flushAddress.mockReturnValueOnce(new Promise((r) => (settle = r)));
    await press("consent");
    await press("payNow");
    await press("wallet writes address");
    settle({});

    expect(await screen.findByText("generalError")).toBeVisible();
    expect(submitPayment).not.toHaveBeenCalled();

    flushAddress.mockResolvedValue({});
    await press("payNow");
    await waitFor(() => expect(submitPayment).toHaveBeenCalledOnce());
    expect(flushAddress).toHaveBeenLastCalledWith(expect.any(Function));
  });
});

it("has the form check a cart that a wallet marked before the page loaded", async () => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  vi.mocked(getCheckoutOrder).mockResolvedValue(cart);
  flushAddress.mockResolvedValue({});
  renderCheckout(walletCart);
  await press("consent");
  await press("payNow");

  await waitFor(() => expect(submitPayment).toHaveBeenCalledOnce());
  expect(flushAddress).toHaveBeenCalledWith(expect.any(Function));
});
