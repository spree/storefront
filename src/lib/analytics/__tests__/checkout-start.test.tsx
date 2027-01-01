import type { Cart } from "@spree/sdk";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CheckoutPageContent } from "@/app/[country]/[locale]/(checkout)/checkout/[id]/CheckoutPageContent";
import {
  getCheckoutOrder,
  getCheckoutOrderFields,
  updateOrderAddresses,
} from "@/lib/data/checkout";
import { isAuthenticated } from "@/lib/data/cookies";
import { resolveMarket } from "@/lib/data/markets";
import { clearConsent, setUpConsent } from "./shopper";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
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
  useAuth: () => ({ user: null, loading: false }),
}));
vi.mock("@/contexts/CartContext", () => ({
  useCart: () => ({ cart: null }),
}));
vi.mock("@/contexts/CheckoutContext", () => ({
  useCheckout: () => ({ setSummaryContent: vi.fn(), setSummaryTotal: vi.fn() }),
}));
// The email saves on blur alone, or with the address.
vi.mock("@/components/checkout/AddressSection", () => ({
  AddressSection: ({
    onEmailBlur,
    onAutoSave,
  }: {
    onEmailBlur: (email: string) => void;
    onAutoSave: (data: { email: string }) => void;
  }) => (
    <>
      <input
        aria-label="email"
        onBlur={(event) => onEmailBlur(event.target.value)}
      />
      <input
        aria-label="address"
        onBlur={(event) => onAutoSave({ email: event.target.value })}
      />
    </>
  ),
}));
vi.mock("@/components/checkout/DeliveryMethodSection", () => ({
  DeliveryMethodSection: () => null,
}));
vi.mock("@/components/checkout/PaymentSection", () => ({
  PaymentSection: () => null,
}));
vi.mock("@/components/policy/PolicyConsent", () => ({
  PolicyConsent: () => null,
}));
vi.mock(
  "@/app/[country]/[locale]/(checkout)/checkout/[id]/CheckoutSidebar",
  () => ({ CheckoutSidebar: () => null }),
);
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

function cartWith(email: string | null): Cart {
  return {
    id: "cart_1",
    email,
    total: "20.00",
    currency: "USD",
    current_step: "address",
    items: [{ id: "li_1", quantity: 1 }],
    fulfillments: [],
    requirements: [],
  } as unknown as Cart;
}

const orderFields = { definitions: [], values: {}, failed: false };

const vendorWindow = window as unknown as {
  dataLayer?: unknown;
  klaviyo?: unknown;
};

/** What each vendor receives, in order, as the shopper starts checkout. */
describe("starting checkout, as the vendors see it", () => {
  let sent: string[];

  beforeEach(() => {
    vi.clearAllMocks();
    setUpConsent("gtm klaviyo", { analytics: true, marketing: true });
    sent = [];
    vendorWindow.dataLayer = {
      push: ({ event }: { event?: string }) => event && sent.push(event),
    };
    vendorWindow.klaviyo = {
      track: (name: string) => sent.push(name),
      identify: ({ email }: { email: string }) => sent.push(`is ${email}`),
    };
  });

  afterEach(() => {
    clearConsent();
    delete vendorWindow.dataLayer;
    delete vendorWindow.klaviyo;
  });

  function openCheckout(cart: Cart | null) {
    render(
      <CheckoutPageContent
        cartId="cart_1"
        urlCountry="us"
        initialData={
          cart
            ? {
                cart,
                countries: [],
                isAuthenticated: false,
                selectableAddresses: [],
                buyingChoices: null,
                orderFields,
              }
            : null
        }
      />,
    );
  }

  function save(field: "email" | "address", email: string) {
    vi.mocked(updateOrderAddresses).mockResolvedValueOnce({
      success: true,
      cart: cartWith(email),
    });
    fireEvent.blur(screen.getByLabelText(field), { target: { value: email } });
  }

  const known = ["begin_checkout", "is ada@example.com", "Started Checkout"];

  it("tells both at once when the cart already has an email", () => {
    openCheckout(cartWith("ada@example.com"));

    expect(sent).toEqual(known);
  });

  it("tells both when the browser loads the cart itself", async () => {
    vi.mocked(getCheckoutOrder).mockResolvedValue(cartWith("ada@example.com"));
    vi.mocked(getCheckoutOrderFields).mockResolvedValue(orderFields);
    vi.mocked(isAuthenticated).mockResolvedValue(false);
    vi.mocked(resolveMarket).mockResolvedValue(null as never);
    openCheckout(null);

    await waitFor(() => expect(sent).toEqual(known));
  });

  it.each(["email", "address"] as const)(
    "tells Klaviyo once the first email is saved with the %s",
    async (field) => {
      openCheckout(cartWith(null));
      expect(sent).toEqual(["begin_checkout"]);

      save(field, "ada@example.com");

      await waitFor(() => expect(sent).toEqual(known));
    },
  );

  it("identifies a corrected email without starting checkout again", async () => {
    openCheckout(cartWith("ada@example.com"));

    save("email", "grace@example.com");

    await waitFor(() =>
      expect(sent).toEqual([...known, "is grace@example.com"]),
    );
  });
});
