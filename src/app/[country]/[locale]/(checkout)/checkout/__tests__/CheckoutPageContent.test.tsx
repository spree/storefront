import type { Cart, CustomFieldDefinition } from "@spree/sdk";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type Ref, useImperativeHandle } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CheckoutOrderFields } from "@/lib/checkout";

const { push, submitPayment } = vi.hoisted(() => ({
  push: vi.fn(),
  submitPayment: vi.fn(),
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

vi.mock("next/dynamic", () => ({ default: () => () => null }));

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
  AddressSection: () => null,
}));
vi.mock("@/components/checkout/DeliveryMethodSection", () => ({
  DeliveryMethodSection: () => null,
}));
vi.mock("@/components/policy/PolicyConsent", () => ({
  PolicyConsent: () => null,
}));
vi.mock("../[id]/CheckoutSidebar", () => ({ CheckoutSidebar: () => null }));
vi.mock("@/components/checkout/PaymentSection", () => ({
  PaymentSection: ({
    ref,
    errors,
    onPaymentComplete,
  }: {
    ref: Ref<{ submit: () => Promise<void> }>;
    errors?: string[];
    onPaymentComplete: (result: { type: "direct" }) => Promise<boolean>;
  }) => {
    useImperativeHandle(ref, () => ({
      submit: () => submitPayment(onPaymentComplete),
    }));
    return <div data-testid="payment-errors">{errors?.join(" ")}</div>;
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

import {
  getCheckoutOrder,
  getCheckoutOrderFields,
  updateCartCustomFields,
  updateCartPoNumber,
  updateOrderAddresses,
} from "@/lib/data/checkout";
import { completeCheckoutOrder } from "@/lib/data/payment";
import { CheckoutPageContent } from "../[id]/CheckoutPageContent";

const giftMessage: CustomFieldDefinition = {
  id: "cfdef_gift",
  namespace: "checkout",
  key: "gift_message",
  full_key: "checkout.gift_message",
  label: "Gift message",
  field_type: "short_text",
  resource_type: "order",
  validations: {
    required: true,
    min: null,
    max: null,
    regex: null,
    multiple: false,
    choices: [],
  },
};

const paymentRequirement = {
  step: "payment",
  field: "payment",
  code: "payment_required",
  message: "Add a payment method",
};

const giftMessageRequirement = {
  step: "payment",
  field: "checkout.gift_message",
  code: "custom_field_required",
  message: "Gift message is required",
};

function cartWith(requirements: Cart["requirements"]): Cart {
  return {
    id: "cart_1",
    email: "shopper@example.com",
    total: "20.00",
    currency: "USD",
    current_step: "payment",
    items: [{ id: "li_1", quantity: 1 }],
    fulfillments: [],
    requirements,
  } as unknown as Cart;
}

const loadedFields: CheckoutOrderFields = {
  definitions: [giftMessage],
  values: {},
  failed: false,
};

const failedFields: CheckoutOrderFields = {
  definitions: [],
  values: {},
  failed: true,
};

function renderCheckout(
  cart: Cart,
  orderFields: CheckoutOrderFields = loadedFields,
) {
  return render(
    <CheckoutPageContent
      cartId="cart_1"
      urlCountry="us"
      initialData={{
        cart,
        countries: [],
        isAuthenticated: true,
        selectableAddresses: [],
        buyingChoices: null,
        orderFields,
      }}
    />,
  );
}

describe("CheckoutPageContent Pay Now", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("asks for a required order field instead of charging the card", async () => {
    const user = userEvent.setup();
    const cart = cartWith([paymentRequirement, giftMessageRequirement]);
    vi.mocked(getCheckoutOrder).mockResolvedValue(cart);
    renderCheckout(cart);

    await user.click(screen.getByRole("button", { name: "payNow" }));

    expect(await screen.findByText("Gift message is required")).toBeVisible();
    expect(screen.getByLabelText("Gift message")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(submitPayment).not.toHaveBeenCalled();
    // The payment itself is left to the payment section to take.
    expect(screen.getByTestId("payment-errors")).toBeEmptyDOMElement();
  });

  it("shows a store's own rule beside the filled in field instead of charging the card", async () => {
    const user = userEvent.setup();
    const cart = cartWith([
      paymentRequirement,
      {
        step: "delivery",
        field: "checkout.gift_message",
        code: "gift_message_unsigned",
        message: "Sign the message",
      },
    ]);
    vi.mocked(updateCartCustomFields).mockResolvedValue({
      success: true,
      cart,
    });
    vi.mocked(getCheckoutOrder).mockResolvedValue(cart);
    renderCheckout(cartWith([paymentRequirement]));

    const input = screen.getByLabelText("Gift message");
    await user.type(input, "Love");
    await user.click(screen.getByRole("button", { name: "payNow" }));

    await waitFor(() =>
      expect(input).toHaveAccessibleDescription("Sign the message"),
    );
    expect(submitPayment).not.toHaveBeenCalled();
  });

  it("saves the typed field, then pays once the cart has it", async () => {
    const user = userEvent.setup();
    const filled = cartWith([paymentRequirement]);
    vi.mocked(updateCartCustomFields).mockResolvedValue({
      success: true,
      cart: filled,
    });
    vi.mocked(getCheckoutOrder).mockResolvedValue(filled);
    renderCheckout(cartWith([paymentRequirement, giftMessageRequirement]));

    await user.type(screen.getByLabelText("Gift message"), "Love you");
    await user.click(screen.getByRole("button", { name: "payNow" }));

    await waitFor(() => expect(submitPayment).toHaveBeenCalled());
    expect(updateCartCustomFields).toHaveBeenCalledWith("cart_1", [
      { key: "checkout.gift_message", value: "Love you" },
    ]);
    // Written before the cart's requirements are read.
    expect(
      vi.mocked(updateCartCustomFields).mock.invocationCallOrder[0],
    ).toBeLessThan(vi.mocked(getCheckoutOrder).mock.invocationCallOrder[0]);
  });

  it("opens the order instead of paying again when another tab placed it", async () => {
    const user = userEvent.setup();
    // The order read back as a cart lists no requirements.
    vi.mocked(getCheckoutOrder).mockResolvedValue({
      ...cartWith([]),
      current_step: "complete",
    });
    renderCheckout(cartWith([paymentRequirement]));

    await user.click(screen.getByRole("button", { name: "payNow" }));

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/us/en/order-placed/cart_1"),
    );
    expect(submitPayment).not.toHaveBeenCalled();
  });

  // Spree refuses every write to a cart that became an order.
  describe("when another tab placed the order and a write is refused", () => {
    beforeEach(() => {
      vi.mocked(getCheckoutOrder).mockResolvedValue({
        ...cartWith([]),
        current_step: "complete",
      });
    });

    async function payAndExpectOrder(): Promise<void> {
      await userEvent.click(screen.getByRole("button", { name: "payNow" }));
      await waitFor(() =>
        expect(push).toHaveBeenCalledWith("/us/en/order-placed/cart_1"),
      );
      expect(submitPayment).not.toHaveBeenCalled();
    }

    it("opens the order after an order field", async () => {
      vi.mocked(updateCartCustomFields).mockResolvedValue({
        success: false,
        error: "Cart not found",
        fieldErrors: {},
        fieldsChanged: false,
      });
      renderCheckout(cartWith([paymentRequirement]));

      await userEvent.type(screen.getByLabelText("Gift message"), "Love you");
      await payAndExpectOrder();
    });

    it("opens the order after a purchase order number", async () => {
      vi.mocked(updateCartPoNumber).mockResolvedValue({
        success: false,
        error: "Cart not found",
      });
      renderCheckout({
        ...cartWith([paymentRequirement]),
        po_number_required: true,
      });

      await userEvent.type(screen.getByRole("textbox", { name: /po/i }), "42");
      await payAndExpectOrder();
    });

    it("opens the order after the account's email", async () => {
      vi.mocked(updateOrderAddresses).mockResolvedValue({
        success: false,
        error: "Cart not found",
      });
      renderCheckout({ ...cartWith([paymentRequirement]), email: null });

      await payAndExpectOrder();
    });
  });

  it("does not pay when the field cannot be saved", async () => {
    const user = userEvent.setup();
    const cart = cartWith([paymentRequirement, giftMessageRequirement]);
    vi.mocked(getCheckoutOrder).mockResolvedValue(cart);
    vi.mocked(updateCartCustomFields).mockResolvedValue({
      success: false,
      error: "Validation failed",
      fieldErrors: { "checkout.gift_message": ["Gift message is too long"] },
      fieldsChanged: false,
    });
    renderCheckout(cart);

    await user.type(screen.getByLabelText("Gift message"), "Love you");
    await user.click(screen.getByRole("button", { name: "payNow" }));

    expect(await screen.findByText("Gift message is too long")).toBeVisible();
    expect(push).not.toHaveBeenCalled();
    expect(submitPayment).not.toHaveBeenCalled();
  });

  it("offers to load order fields again when they could not be read", async () => {
    const user = userEvent.setup();
    vi.mocked(getCheckoutOrderFields).mockResolvedValue(loadedFields);
    renderCheckout(cartWith([paymentRequirement]), failedFields);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "orderDetailsLoadFailed",
    );
    await user.click(screen.getByRole("button", { name: "tryAgain" }));

    expect(await screen.findByLabelText("Gift message")).toBeVisible();
    expect(getCheckoutOrderFields).toHaveBeenCalledWith("cart_1");
    expect(screen.queryByText("orderDetailsLoadFailed")).toBeNull();
  });

  it("does not pay while a required field cannot be loaded", async () => {
    const user = userEvent.setup();
    const cart = cartWith([paymentRequirement, giftMessageRequirement]);
    vi.mocked(getCheckoutOrder).mockResolvedValue(cart);
    vi.mocked(getCheckoutOrderFields).mockResolvedValue(failedFields);
    renderCheckout(cart, failedFields);

    await user.click(screen.getByRole("button", { name: "payNow" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Gift message is required",
    );
    // Pay Now tried the fields once more before giving up.
    expect(getCheckoutOrderFields).toHaveBeenCalledTimes(1);
    expect(submitPayment).not.toHaveBeenCalled();
    expect(screen.getByTestId("payment-errors")).toBeEmptyDOMElement();
  });

  it("does not file a line's required field with the order fields", async () => {
    const user = userEvent.setup();
    const lineRequirement = {
      step: "cart",
      field: "checkout.gift_message",
      code: "custom_field_required",
      message: "Engraving is required for Ring",
      line_item_id: "li_1",
    };
    const cart = cartWith([paymentRequirement, lineRequirement]);
    vi.mocked(getCheckoutOrder).mockResolvedValue(cart);
    vi.mocked(getCheckoutOrderFields).mockResolvedValue(failedFields);
    renderCheckout(cart, failedFields);

    await user.click(screen.getByRole("button", { name: "payNow" }));

    // Not beside the offer to reload the order fields, which cannot clear it.
    expect(
      await screen.findByText("Engraving is required for Ring"),
    ).toBeVisible();
    expect(
      screen.getByText("orderDetailsLoadFailed").parentElement,
    ).not.toHaveTextContent("Engraving is required for Ring");
    expect(submitPayment).not.toHaveBeenCalled();
  });

  it("shows the fields Pay Now manages to load and asks for the required one", async () => {
    const user = userEvent.setup();
    const cart = cartWith([paymentRequirement, giftMessageRequirement]);
    vi.mocked(getCheckoutOrder).mockResolvedValue(cart);
    vi.mocked(getCheckoutOrderFields).mockResolvedValue(loadedFields);
    renderCheckout(cart, failedFields);

    await user.click(screen.getByRole("button", { name: "payNow" }));

    expect(await screen.findByText("Gift message is required")).toBeVisible();
    expect(screen.getByLabelText("Gift message")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(submitPayment).not.toHaveBeenCalled();
  });
});

describe("CheckoutPageContent without a company", () => {
  const hidden = (pricing_access: Cart["pricing_access"]): Cart => ({
    ...cartWith([paymentRequirement]),
    pricing_access,
  });
  const payNow = () =>
    userEvent.click(screen.getByRole("button", { name: "payNow" }));

  beforeEach(() => {
    vi.clearAllMocks();
    submitPayment.mockReset();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("shows the prices once the email was confirmed in another tab", async () => {
    renderCheckout(hidden("email_confirmation_required"));
    expect(screen.getByText("confirm_email.title")).toBeVisible();

    vi.mocked(getCheckoutOrder).mockResolvedValue(hidden("approval_pending"));
    await payNow();
    expect(await screen.findByText("approval.title")).toBeVisible();

    vi.mocked(getCheckoutOrder).mockResolvedValue(hidden(null));
    await payNow();
    await waitFor(() =>
      expect(screen.queryByText("approval.title")).toBeNull(),
    );
    // The shopper has not seen the total yet.
    expect(submitPayment).not.toHaveBeenCalled();

    await payNow();
    await waitFor(() => expect(submitPayment).toHaveBeenCalledOnce());
  });

  it("brings the notice back into view when the order is refused again", async () => {
    const cart = hidden(null);
    vi.mocked(getCheckoutOrder).mockResolvedValue(cart);
    vi.mocked(completeCheckoutOrder).mockResolvedValue({
      success: false,
      error: "Register a company",
      code: "company_activation_required",
    });
    submitPayment.mockImplementation((complete) =>
      complete({ type: "direct" }),
    );
    renderCheckout(cart);

    await payNow();
    const notice = (await screen.findByText("register.title")).closest(
      "[role=alert]",
    );
    const scrolled = vi.mocked(Element.prototype.scrollIntoView);
    scrolled.mockClear();

    await payNow();
    await waitFor(() => expect(submitPayment).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(scrolled.mock.contexts).toContain(notice));
  });
});
