import type { Cart } from "@spree/sdk";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { type Ref, useImperativeHandle } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { push, submitPayment } = vi.hoisted(() => ({
  push: vi.fn(),
  submitPayment: vi.fn(),
}));
const mockAutoSaves: Promise<{ error?: string }>[] = [];

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/us/en/checkout/cart_1",
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/dynamic", () => ({ default: () => () => null }));

vi.mock("@/contexts/StoreContext", () => ({
  useStore: () => ({ companyRegistration: true, supportEmail: null }),
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: null, loading: false }),
}));
vi.mock("@/contexts/CartContext", () => ({
  useCart: () => ({ cart: null }),
}));
vi.mock("@/contexts/CheckoutContext", () => ({
  useCheckout: () => ({ setSummaryContent: vi.fn(), setSummaryTotal: vi.fn() }),
}));

// Saves on blur, as the real address block does when focus leaves it. Its
// flush waits for the last save and sends the address once more if the cart
// refused it, as the real one does for a typed address the form still shows.
vi.mock("@/components/checkout/AddressSection", () => ({
  AddressSection: ({
    ref,
    onAutoSave,
  }: {
    ref: Ref<{ flush: () => Promise<{ error?: string }> }>;
    onAutoSave: (data: { email: string }) => Promise<{ error?: string }>;
  }) => {
    useImperativeHandle(ref, () => ({
      flush: async () => {
        const last = mockAutoSaves.at(-1);
        if (!last || !(await last).error) return {};
        const retry = onAutoSave({ email: "buyer@example.com" });
        mockAutoSaves.push(retry);
        return retry;
      },
    }));
    return (
      <input
        aria-label="address"
        onBlur={() => {
          mockAutoSaves.push(onAutoSave({ email: "buyer@example.com" }));
        }}
      />
    );
  },
}));
vi.mock("@/components/policy/PolicyConsent", () => ({
  PolicyConsent: () => null,
}));
vi.mock("../[id]/CheckoutSidebar", () => ({ CheckoutSidebar: () => null }));
vi.mock("@/components/checkout/PaymentSection", () => ({
  PaymentSection: ({ ref }: { ref: Ref<{ submit: () => Promise<void> }> }) => {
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

import { getCheckoutOrder, updateOrderAddresses } from "@/lib/data/checkout";
import { CheckoutPageContent } from "../[id]/CheckoutPageContent";

const mockGetCheckoutOrder = vi.mocked(getCheckoutOrder);
const mockUpdateOrderAddresses = vi.mocked(updateOrderAddresses);
type SaveResult = Awaited<ReturnType<typeof updateOrderAddresses>>;

function buildCart(
  fulfillments: unknown[],
  extraRequirements: unknown[] = [],
): Cart {
  return {
    id: "cart_1",
    email: "buyer@example.com",
    total: "94.98",
    currency: "USD",
    current_step: "payment",
    items: [{ id: "li_1", quantity: 1 }],
    requirements: [
      {
        step: "payment",
        field: "payment",
        code: "payment_required",
        message: "Add a payment method",
      },
      ...extraRequirements,
    ],
    fulfillments,
  } as unknown as Cart;
}

const standard = {
  id: "ful_2",
  stock_location: null,
  delivery_rates: [
    {
      id: "rate_pickup",
      name: "Store Pickup",
      display_cost: "$0.00",
      selected: false,
    },
    {
      id: "rate_standard",
      name: "Standard",
      display_cost: "$5.00",
      selected: true,
    },
  ],
};

function renderCheckout(shownCart: Cart) {
  return render(
    <CheckoutPageContent
      cartId="cart_1"
      urlCountry="us"
      initialData={{
        cart: shownCart,
        countries: [],
        isAuthenticated: true,
        selectableAddresses: [],
        buyingChoices: null,
        orderFields: { definitions: [], values: {}, failed: false },
      }}
    />,
  );
}

// The press leaves the address block between pointerdown and click, as a
// real mouse press does when the address field still has focus.
async function pressPlaceOrder({ leavingAddress = false } = {}) {
  const button = screen.getByRole("button", { name: "payNow" });
  await act(async () => {
    fireEvent.pointerDown(button, { button: 0 });
    if (leavingAddress) fireEvent.blur(screen.getByLabelText("address"));
    fireEvent.click(button);
  });
}

describe("CheckoutPageContent Place Order delivery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAutoSaves.length = 0;
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("stops and points at delivery when the press saved an address the buyer had not seen options for", async () => {
    renderCheckout(buildCart([]));
    mockGetCheckoutOrder.mockResolvedValue(buildCart([standard]));
    expect(
      screen.getByText("enterShippingAddressForMethods"),
    ).toBeInTheDocument();

    await pressPlaceOrder();

    expect(submitPayment).not.toHaveBeenCalled();
    expect(screen.getByText("chooseDeliveryMethod")).toBeInTheDocument();
    expect(document.activeElement).toHaveAttribute("aria-checked", "true");
    expect(document.activeElement?.closest("label")).toHaveTextContent(
      "Standard",
    );
  });

  it("waits for the address save the press started before reading the cart", async () => {
    renderCheckout(buildCart([]));
    let resolveSave: (result: SaveResult) => void = () => {};
    mockUpdateOrderAddresses.mockReturnValue(
      new Promise<SaveResult>((resolve) => {
        resolveSave = resolve;
      }),
    );
    let saved = false;
    mockGetCheckoutOrder.mockImplementation(async () =>
      buildCart(saved ? [standard] : []),
    );

    await pressPlaceOrder({ leavingAddress: true });
    await act(async () => {
      saved = true;
      resolveSave({ success: true, cart: buildCart([standard]) });
    });

    expect(submitPayment).not.toHaveBeenCalled();
    expect(screen.getByText("chooseDeliveryMethod")).toBeInTheDocument();
  });

  it("opens the order when the address save fails because another tab placed it", async () => {
    renderCheckout(buildCart([standard]));
    mockUpdateOrderAddresses.mockResolvedValue({
      success: false,
      error: "Cart not found",
    } as SaveResult);
    mockGetCheckoutOrder.mockResolvedValue({
      ...buildCart([standard]),
      current_step: "complete",
    });

    await pressPlaceOrder({ leavingAddress: true });

    expect(push).toHaveBeenCalledWith("/us/en/order-placed/cart_1");
    expect(submitPayment).not.toHaveBeenCalled();
  });

  it("stops when the address save the press started fails", async () => {
    renderCheckout(buildCart([standard]));
    mockGetCheckoutOrder.mockResolvedValue(buildCart([standard]));
    mockUpdateOrderAddresses.mockResolvedValue({
      success: false,
      error: "Postal code is invalid",
    } as SaveResult);

    await pressPlaceOrder({ leavingAddress: true });

    expect(submitPayment).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByText("Postal code is invalid")).toBeInTheDocument();
  });

  it("stops when the address save fails before the button is released", async () => {
    renderCheckout(buildCart([standard]));
    mockUpdateOrderAddresses.mockResolvedValue({
      success: false,
      error: "Postal code is invalid",
    } as SaveResult);
    mockGetCheckoutOrder.mockResolvedValue(buildCart([standard]));
    const button = screen.getByRole("button", { name: "payNow" });

    await act(async () => {
      fireEvent.pointerDown(button, { button: 0 });
      fireEvent.blur(screen.getByLabelText("address"));
    });
    await expect(mockAutoSaves[0]).resolves.toEqual({
      error: "Postal code is invalid",
    });
    await act(async () => {
      fireEvent.click(button);
    });

    expect(submitPayment).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByText("Postal code is invalid")).toBeInTheDocument();
  });

  it("tries a failed address save again on a later press and pays once it saves", async () => {
    renderCheckout(buildCart([standard]));
    mockUpdateOrderAddresses
      .mockResolvedValueOnce({
        success: false,
        error: "Network down",
      } as SaveResult)
      .mockResolvedValueOnce({ success: true, cart: buildCart([standard]) });
    mockGetCheckoutOrder.mockResolvedValue(buildCart([standard]));

    await act(async () => {
      fireEvent.blur(screen.getByLabelText("address"));
    });
    expect(screen.getByText("Network down")).toBeInTheDocument();

    await pressPlaceOrder();

    expect(mockUpdateOrderAddresses).toHaveBeenCalledTimes(2);
    expect(submitPayment).toHaveBeenCalledOnce();
    expect(screen.queryByText("Network down")).not.toBeInTheDocument();
  });

  it("pays once when Place Order is pressed again while the address save is still running", async () => {
    renderCheckout(buildCart([standard]));
    let resolveSave: (result: SaveResult) => void = () => {};
    mockUpdateOrderAddresses.mockReturnValue(
      new Promise<SaveResult>((resolve) => {
        resolveSave = resolve;
      }),
    );
    mockGetCheckoutOrder.mockResolvedValue(buildCart([standard]));

    await pressPlaceOrder({ leavingAddress: true });
    await pressPlaceOrder();
    await act(async () => {
      resolveSave({ success: true, cart: buildCart([standard]) });
    });

    expect(submitPayment).toHaveBeenCalledOnce();
  });

  it("points at a changed delivery alongside another unmet requirement", async () => {
    renderCheckout(buildCart([]));
    const unmet = {
      step: "cart",
      field: "items",
      code: "cart_invalid",
      message: "An item is out of stock",
    };
    mockGetCheckoutOrder.mockResolvedValue(buildCart([standard], [unmet]));

    await pressPlaceOrder();

    expect(submitPayment).not.toHaveBeenCalled();
    expect(screen.getByText("chooseDeliveryMethod")).toBeInTheDocument();
    expect(screen.getByText("An item is out of stock")).toBeInTheDocument();
    expect(document.activeElement?.closest("label")).toHaveTextContent(
      "Standard",
    );
  });

  it("pays when the delivery on screen is the one the server holds", async () => {
    renderCheckout(buildCart([standard]));
    mockGetCheckoutOrder.mockResolvedValue(buildCart([standard]));

    await pressPlaceOrder();

    expect(submitPayment).toHaveBeenCalledOnce();
    expect(screen.queryByText("chooseDeliveryMethod")).not.toBeInTheDocument();
  });

  it("pays when a rebuild kept the same delivery under new ids", async () => {
    renderCheckout(buildCart([standard]));
    mockGetCheckoutOrder.mockResolvedValue(
      buildCart([
        {
          ...standard,
          id: "ful_3",
          delivery_rates: standard.delivery_rates.map((rate) => ({
            ...rate,
            id: `${rate.id}_rebuilt`,
          })),
        },
      ]),
    );

    await pressPlaceOrder();

    expect(submitPayment).toHaveBeenCalledOnce();
  });

  it("shows no delivery method for a digital-only cart and pays without one", async () => {
    const digital = {
      id: "ful_d1",
      fulfillment_type: "digital",
      status: "unfulfilled",
      stock_location: null,
      delivery_rates: [{ id: "rate_digital", name: "Digital", selected: true }],
    };
    renderCheckout(buildCart([digital]));
    // A rebuild proposes the digital delivery again under new ids.
    mockGetCheckoutOrder.mockResolvedValue(
      buildCart([
        {
          ...digital,
          id: "ful_d2",
          delivery_rates: [
            { id: "rate_digital_2", name: "Digital", selected: true },
          ],
        },
      ]),
    );
    expect(screen.queryByText("shippingMethod")).not.toBeInTheDocument();
    expect(
      document.getElementById("checkout-section-shipping"),
    ).not.toBeInTheDocument();

    await pressPlaceOrder();

    expect(submitPayment).toHaveBeenCalledOnce();
    expect(screen.queryByText("chooseDeliveryMethod")).not.toBeInTheDocument();
  });
});
