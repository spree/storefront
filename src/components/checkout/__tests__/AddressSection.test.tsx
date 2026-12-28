import type { Cart, Country } from "@spree/sdk";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));

import {
  AddressSection,
  type AddressSectionHandle,
} from "@/components/checkout/AddressSection";
import type { User } from "@/contexts/AuthContext";

const countries = [{ iso: "US", name: "United States" }] as Country[];

const user: User = {
  id: "cus_1",
  email: "buyer@example.com",
  first_name: "Ada",
  last_name: "Lovelace",
};

function cartWith(overrides: Partial<Cart> = {}): Cart {
  return {
    id: "cart_1",
    email: null,
    shipping_address: null,
    ...overrides,
  } as unknown as Cart;
}

function renderSection(
  props: Partial<React.ComponentProps<typeof AddressSection>> = {},
) {
  const onAutoSave = vi.fn().mockResolvedValue({});
  const onEmailBlur = vi.fn().mockResolvedValue(undefined);
  const defaults: React.ComponentProps<typeof AddressSection> = {
    cart: cartWith(),
    countries,
    selectableAddresses: [],
    isAuthenticated: true,
    signInUrl: "/us/en/account",
    fetchStates: vi.fn().mockResolvedValue([]),
    onEmailBlur,
    onAutoSave,
    user: null,
  };
  const view = render(<AddressSection {...defaults} {...props} />);
  return {
    ...view,
    onAutoSave,
    rerenderWith: (
      next: Partial<React.ComponentProps<typeof AddressSection>>,
    ) => view.rerender(<AddressSection {...defaults} {...props} {...next} />),
  };
}

function fillAddress() {
  fireEvent.change(document.getElementById("ship-last_name") as HTMLElement, {
    target: { value: "Lovelace" },
  });
  fireEvent.change(document.getElementById("ship-address1") as HTMLElement, {
    target: { value: "1 Main St" },
  });
  fireEvent.change(document.getElementById("ship-city") as HTMLElement, {
    target: { value: "New York" },
  });
  fireEvent.change(document.getElementById("ship-postal_code") as HTMLElement, {
    target: { value: "10001" },
  });
}

describe("AddressSection email for a signed-in customer", () => {
  it("shows the account email once it loads on a fresh render of checkout", () => {
    // Reload: the cart has no email yet and the account arrives after mount.
    const { rerenderWith } = renderSection({ user: null });
    const input = screen.getByRole("textbox", { name: "emailAddress" });
    expect(input).toHaveValue("");
    expect(input).not.toBeDisabled();

    rerenderWith({ user });

    expect(input).toHaveValue("buyer@example.com");
    expect(input).toBeDisabled();
    expect(screen.getByText("usingAccountEmail")).toBeInTheDocument();
  });

  it("saves the typed address with the account email", async () => {
    const { rerenderWith, onAutoSave } = renderSection({ user: null });
    rerenderWith({ user });

    fillAddress();
    fireEvent.focusOut(
      document.getElementById("ship-postal_code") as HTMLElement,
    );

    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(1));
    expect(onAutoSave.mock.calls[0][0]).toMatchObject({
      email: "buyer@example.com",
      shipping_address: expect.objectContaining({ address1: "1 Main St" }),
    });
  });

  it("saves the saved address the buyer picked before the account email loaded", async () => {
    const addressA = {
      id: "addr_a",
      first_name: "Ada",
      last_name: "Lovelace",
      address1: "1 Main St",
      city: "New York",
      postal_code: "10001",
      country_code: "US",
      is_default_shipping: true,
    };
    const addressB = {
      ...addressA,
      id: "addr_b",
      address1: "2 Side St",
      postal_code: "10002",
      is_default_shipping: false,
    };
    const { rerenderWith, onAutoSave } = renderSection({
      user: null,
      selectableAddresses: [
        addressA,
        addressB,
      ] as unknown as React.ComponentProps<
        typeof AddressSection
      >["selectableAddresses"],
    });

    // Nothing is saved while there is no email to send.
    fireEvent.click(screen.getAllByRole("radio")[1]);
    expect(onAutoSave).not.toHaveBeenCalled();

    rerenderWith({ user });

    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(1));
    expect(onAutoSave.mock.calls[0][0]).toEqual({
      email: "buyer@example.com",
      shipping_address_id: "addr_b",
    });
  });

  it("lets a guest type their own email", () => {
    renderSection({ isAuthenticated: false });
    const input = screen.getByRole("textbox", { name: "emailAddress" });
    fireEvent.change(input, { target: { value: "guest@example.com" } });

    expect(input).toHaveValue("guest@example.com");
    expect(input).not.toBeDisabled();
    expect(screen.queryByText("usingAccountEmail")).not.toBeInTheDocument();
  });
});

describe("AddressSection when the cart refuses a saved address", () => {
  const addressA = {
    id: "addr_a",
    first_name: "Ada",
    last_name: "Lovelace",
    address1: "1 Main St",
    city: "New York",
    postal_code: "10001",
    country_code: "US",
    is_default_shipping: false,
  };
  const addressB = {
    ...addressA,
    id: "addr_b",
    address1: "2 Side St",
    postal_code: "10002",
  };
  const selectable = [addressA, addressB] as unknown as React.ComponentProps<
    typeof AddressSection
  >["selectableAddresses"];
  const cartOnA = cartWith({
    email: "buyer@example.com",
    shipping_address: addressA,
  } as unknown as Partial<Cart>);

  function radioFor(street: string) {
    const row = screen.getByText(new RegExp(street)).closest("label");
    return row?.querySelector('[role="radio"]') as HTMLElement;
  }

  it("goes back to the address the cart holds and sends the pick again next time", async () => {
    const onAutoSave = vi
      .fn()
      .mockResolvedValue({ error: "Zip is not valid for the state." });
    renderSection({
      user,
      cart: cartOnA,
      selectableAddresses: selectable,
      onAutoSave,
    });

    fireEvent.click(radioFor("2 Side St"));
    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(radioFor("1 Main St")).toHaveAttribute("aria-checked", "true"),
    );
    expect(radioFor("2 Side St")).toHaveAttribute("aria-checked", "false");

    fireEvent.click(radioFor("2 Side St"));
    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(2));
  });

  it("keeps a later pick when an earlier one is refused after it", async () => {
    const addressC = {
      ...addressA,
      id: "addr_c",
      address1: "3 Far St",
      postal_code: "10003",
    };
    let refuseB: (value: { error: string }) => void = () => {};
    const onAutoSave = vi
      .fn()
      .mockImplementationOnce(
        () => new Promise((resolve) => (refuseB = resolve)),
      )
      .mockResolvedValue({});
    renderSection({
      user,
      cart: cartOnA,
      selectableAddresses: [
        ...selectable,
        addressC,
      ] as unknown as React.ComponentProps<
        typeof AddressSection
      >["selectableAddresses"],
      onAutoSave,
    });

    fireEvent.click(radioFor("2 Side St"));
    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(1));
    fireEvent.click(radioFor("3 Far St"));
    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(2));
    refuseB({ error: "Zip is not valid for the state." });

    await waitFor(() =>
      expect(radioFor("3 Far St")).toHaveAttribute("aria-checked", "true"),
    );
    expect(radioFor("1 Main St")).toHaveAttribute("aria-checked", "false");
  });

  it("saves the edited address to the cart again, and keeps the dialog open with the refusal", async () => {
    const onAutoSave = vi
      .fn()
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockResolvedValue({ error: "Zip is not valid for the state." });
    const onUpdateSavedAddress = vi
      .fn()
      .mockResolvedValue({ ...addressA, postal_code: "94111" });
    renderSection({
      user,
      cart: cartOnA,
      selectableAddresses: selectable,
      onAutoSave,
      onUpdateSavedAddress,
    });

    // Away and back, so the cart has taken this id and a plain pick of it
    // would send nothing.
    fireEvent.click(radioFor("2 Side St"));
    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(1));
    fireEvent.click(radioFor("1 Main St"));
    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getAllByText("edit")[0]);
    fireEvent.click(await screen.findByText("saveAddress"));

    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(3));
    expect(onAutoSave.mock.calls[2][0]).toEqual({
      email: "buyer@example.com",
      shipping_address_id: "addr_a",
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "addressSavedButUnusable",
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("AddressSection flush before Place Order", () => {
  const addressA = {
    id: "addr_a",
    first_name: "Ada",
    last_name: "Lovelace",
    address1: "1 Main St",
    city: "New York",
    postal_code: "10001",
    country_code: "US",
    is_default_shipping: false,
  };
  const addressB = {
    ...addressA,
    id: "addr_b",
    address1: "2 Side St",
    postal_code: "10002",
  };
  const selectable = [addressA, addressB] as unknown as React.ComponentProps<
    typeof AddressSection
  >["selectableAddresses"];
  const cartOnA = cartWith({
    email: "buyer@example.com",
    shipping_address: addressA,
  } as unknown as Partial<Cart>);
  const refused = { error: "Zip is not valid for the state." };

  function radioFor(text: string) {
    const row = screen.getByText(new RegExp(text)).closest("label");
    return row?.querySelector('[role="radio"]') as HTMLElement;
  }

  function changeField(id: string, value: string) {
    fireEvent.change(document.getElementById(id) as HTMLElement, {
      target: { value },
    });
  }

  it("sends nothing when the form shows the address the cart holds", async () => {
    const ref = createRef<AddressSectionHandle>();
    const { onAutoSave } = renderSection({ ref, user, cart: cartOnA });

    await expect(ref.current?.flush()).resolves.toEqual({});
    expect(onAutoSave).not.toHaveBeenCalled();
  });

  it("waits for a refused saved-address pick and does not send it again once the cart's address is back", async () => {
    const ref = createRef<AddressSectionHandle>();
    const onAutoSave = vi.fn().mockResolvedValue(refused);
    renderSection({
      ref,
      user,
      cart: cartOnA,
      selectableAddresses: selectable,
      onAutoSave,
    });

    fireEvent.click(radioFor("2 Side St"));
    let result: { error?: string } | undefined;
    await act(async () => {
      result = await ref.current?.flush();
    });

    expect(result).toEqual({});
    expect(onAutoSave).toHaveBeenCalledOnce();
  });

  it("refuses to go on when a new address was started after a refused pick", async () => {
    const ref = createRef<AddressSectionHandle>();
    let refuseB: (value: { error: string }) => void = () => {};
    const onAutoSave = vi
      .fn()
      .mockImplementationOnce(
        () => new Promise((resolve) => (refuseB = resolve)),
      );
    renderSection({
      ref,
      user,
      cart: cartOnA,
      selectableAddresses: selectable,
      onAutoSave,
    });

    fireEvent.click(radioFor("2 Side St"));
    await waitFor(() => expect(onAutoSave).toHaveBeenCalledOnce());
    fireEvent.click(radioFor("useDifferentAddress"));
    const flushed = ref.current?.flush();
    refuseB(refused);

    await expect(flushed).resolves.toEqual({
      error: "finishShippingAddress",
    });
    expect(onAutoSave).toHaveBeenCalledOnce();
  });

  it("sends a refused typed address again, as the form still shows it", async () => {
    const ref = createRef<AddressSectionHandle>();
    const onAutoSave = vi
      .fn()
      .mockResolvedValueOnce(refused)
      .mockResolvedValueOnce({});
    renderSection({ ref, user, cart: cartOnA, onAutoSave });

    changeField("ship-address1", "9 New St");
    fireEvent.focusOut(document.getElementById("ship-address1") as HTMLElement);

    await expect(ref.current?.flush()).resolves.toEqual({});
    expect(onAutoSave).toHaveBeenCalledTimes(2);
    expect(onAutoSave.mock.calls[1][0].shipping_address).toMatchObject({
      address1: "9 New St",
    });
  });

  it("sends an address typed back while its replacement was saving", async () => {
    const ref = createRef<AddressSectionHandle>();
    let finish: (value: object) => void = () => {};
    const onAutoSave = vi
      .fn()
      .mockImplementationOnce(() => new Promise((r) => (finish = r)))
      .mockResolvedValue({});
    renderSection({ ref, user, cart: cartOnA, onAutoSave });

    changeField("ship-address1", "9 New St");
    fireEvent.focusOut(document.getElementById("ship-address1") as HTMLElement);
    const flushed = ref.current?.flush();
    changeField("ship-address1", "1 Main St");
    // The page has not rendered this cart yet.
    finish({
      cart: {
        ...cartOnA,
        shipping_address: { ...addressA, address1: "9 New St" },
      },
    });

    await expect(flushed).resolves.toEqual({});
    expect(onAutoSave).toHaveBeenCalledTimes(2);
    expect(onAutoSave.mock.calls[1][0].shipping_address.address1).toBe(
      "1 Main St",
    );
  });

  describe("after a wallet may have written to the cart", () => {
    const walletCart = {
      ...cartOnA,
      email: "wallet@example.com",
      shipping_address: { ...addressA, quick_checkout: true },
    } as unknown as Cart;

    it("saves the form over the wallet's address, even one saved before", async () => {
      const ref = createRef<AddressSectionHandle>();
      const onAutoSave = vi.fn().mockResolvedValue({});
      renderSection({ ref, user, cart: cartOnA, onAutoSave });
      changeField("ship-address1", "9 New St");
      fireEvent.focusOut(
        document.getElementById("ship-address1") as HTMLElement,
      );
      await ref.current?.flush();
      onAutoSave.mockClear();

      await ref.current?.flush(async () => walletCart);

      expect(onAutoSave).toHaveBeenCalledOnce();
      expect(onAutoSave.mock.calls[0][0]).toMatchObject({
        email: "buyer@example.com",
        // Blank and unmarked, so nothing of the wallet's address stays.
        shipping_address: {
          address1: "9 New St",
          address2: "",
          quick_checkout: false,
        },
      });
    });

    it("saves the form's email back when the wallet gave the same address", async () => {
      const ref = createRef<AddressSectionHandle>();
      const onAutoSave = vi.fn().mockResolvedValue({});
      renderSection({ ref, user, cart: cartOnA, onAutoSave });

      await ref.current?.flush(async () => walletCart);

      expect(onAutoSave).toHaveBeenCalledOnce();
      expect(onAutoSave.mock.calls[0][0].email).toBe("buyer@example.com");
    });

    it("leaves an address another tab saved since", async () => {
      const ref = createRef<AddressSectionHandle>();
      // This tab's cart still has the wallet's mark; the server's does not.
      const { onAutoSave } = renderSection({ ref, user, cart: walletCart });

      await expect(
        ref.current?.flush(
          async () =>
            ({
              ...cartOnA,
              shipping_address: { ...addressB, quick_checkout: false },
            }) as unknown as Cart,
        ),
      ).resolves.toEqual({});
      expect(onAutoSave).not.toHaveBeenCalled();
    });

    it("leaves the wallet's stand-in name and street out of the form", async () => {
      const ref = createRef<AddressSectionHandle>();
      const standIn = {
        ...cartOnA,
        shipping_address: {
          ...addressA,
          first_name: "Express",
          last_name: "Checkout",
          address1: "TBD",
          quick_checkout: true,
        },
      } as unknown as Cart;
      renderSection({ ref, user, cart: standIn });

      expect(document.getElementById("ship-address1")).toHaveValue("");
      expect(document.getElementById("ship-postal_code")).toHaveValue("10001");
      await expect(ref.current?.flush(async () => standIn)).resolves.toEqual({
        error: "finishShippingAddress",
      });
    });

    it("refuses to go on without an email or without the cart", async () => {
      const ref = createRef<AddressSectionHandle>();
      const { onAutoSave } = renderSection({
        ref,
        user: null,
        isAuthenticated: false,
        cart: { ...cartOnA, email: null },
      });

      await expect(ref.current?.flush(async () => walletCart)).resolves.toEqual(
        { error: "enterEmail" },
      );
      await expect(ref.current?.flush(async () => null)).resolves.toEqual({
        error: "failedToLoadCheckout",
      });
      expect(onAutoSave).not.toHaveBeenCalled();
    });

    it("reads the cart only once a running save has settled", async () => {
      const ref = createRef<AddressSectionHandle>();
      let finish: (value: object) => void = () => {};
      const onAutoSave = vi.fn(() => new Promise((r) => (finish = r)));
      renderSection({
        ref,
        user,
        cart: cartOnA,
        onAutoSave: onAutoSave as never,
      });
      changeField("ship-address1", "9 New St");
      fireEvent.focusOut(
        document.getElementById("ship-address1") as HTMLElement,
      );

      const readCart = vi.fn(async () => cartOnA);
      const flushed = ref.current?.flush(readCart);
      await act(async () => {});
      expect(readCart).not.toHaveBeenCalled();
      finish({});
      await flushed;
      expect(readCart).toHaveBeenCalledOnce();
    });
  });

  it("settles the save that replaced the one it was waiting on, and sends what the form shows", async () => {
    const ref = createRef<AddressSectionHandle>();
    let refuseFirst: (value: { error: string }) => void = () => {};
    const onAutoSave = vi
      .fn()
      .mockImplementationOnce(
        () => new Promise((resolve) => (refuseFirst = resolve)),
      )
      .mockResolvedValueOnce(refused)
      .mockResolvedValueOnce(refused);
    renderSection({ ref, user, cart: cartOnA, onAutoSave });

    changeField("ship-address1", "9 New St");
    fireEvent.focusOut(document.getElementById("ship-address1") as HTMLElement);
    const flushed = ref.current?.flush();
    changeField("ship-address1", "10 Other St");
    fireEvent.focusOut(document.getElementById("ship-address1") as HTMLElement);
    refuseFirst(refused);

    await expect(flushed).resolves.toEqual(refused);
    expect(onAutoSave).toHaveBeenCalledTimes(3);
    expect(onAutoSave.mock.calls[2][0].shipping_address).toMatchObject({
      address1: "10 Other St",
    });
  });
});

describe("AddressSection for a digital-only cart", () => {
  const savedAddress = {
    id: "addr_1",
    first_name: "Ada",
    last_name: "Lovelace",
    address1: "1 Main St",
    city: "New York",
    postal_code: "10001",
    country_code: "US",
  } as unknown as React.ComponentProps<
    typeof AddressSection
  >["selectableAddresses"][number];

  it("asks for the email but shows no shipping address", () => {
    renderSection({ shippingRequired: false, isAuthenticated: false });
    expect(
      screen.getByRole("textbox", { name: "emailAddress" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("shippingAddress")).not.toBeInTheDocument();
    expect(document.getElementById("ship-address1")).toBeNull();
  });

  it("saves only the email when it loses focus", async () => {
    const onEmailBlur = vi.fn().mockResolvedValue(undefined);
    const { onAutoSave } = renderSection({
      shippingRequired: false,
      isAuthenticated: false,
      onEmailBlur,
    });
    const input = screen.getByRole("textbox", { name: "emailAddress" });
    fireEvent.change(input, { target: { value: "guest@example.com" } });
    fireEvent.blur(input);
    await waitFor(() =>
      expect(onEmailBlur).toHaveBeenCalledWith("guest@example.com"),
    );
    expect(onAutoSave).not.toHaveBeenCalled();
  });

  it("does not put a saved address on the cart", async () => {
    const { onAutoSave } = renderSection({
      shippingRequired: false,
      selectableAddresses: [savedAddress],
      user,
    });
    await act(async () => {});
    expect(onAutoSave).not.toHaveBeenCalled();
  });

  it("flushes a typed email the cart does not hold yet, and no address", async () => {
    const ref = createRef<AddressSectionHandle>();
    const onEmailBlur = vi.fn().mockResolvedValue(undefined);
    const { onAutoSave } = renderSection({
      ref,
      shippingRequired: false,
      isAuthenticated: false,
      onEmailBlur,
    });
    fireEvent.change(screen.getByRole("textbox", { name: "emailAddress" }), {
      target: { value: "guest@example.com" },
    });
    let result: { error?: string } | undefined;
    await act(async () => {
      result = await ref.current?.flush();
    });
    expect(result).toEqual({});
    expect(onEmailBlur).toHaveBeenCalledWith("guest@example.com");
    expect(onAutoSave).not.toHaveBeenCalled();
  });
});

describe("AddressSection when a digital-only cart comes to need shipping", () => {
  it("does not save the initial saved address later in the session", async () => {
    const savedAddress = {
      id: "addr_1",
      first_name: "Ada",
      last_name: "Lovelace",
      address1: "1 Main St",
      city: "New York",
      postal_code: "10001",
      country_code: "US",
    } as unknown as React.ComponentProps<
      typeof AddressSection
    >["selectableAddresses"][number];
    const { onAutoSave, rerenderWith } = renderSection({
      shippingRequired: false,
      selectableAddresses: [savedAddress],
      user,
    });
    await act(async () => {});
    rerenderWith({ shippingRequired: true });
    await act(async () => {});
    expect(onAutoSave).not.toHaveBeenCalled();
  });
});
