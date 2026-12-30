"use client";

import type {
  Address,
  AddressCreateParams,
  AddressUpdateParams,
  Cart,
  CartAddressParams,
  Country,
  CountryCode,
  State,
} from "@spree/sdk";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { AddressEditModal } from "@/components/checkout/AddressEditModal";
import { AddressFormFields } from "@/components/checkout/AddressFormFields";
import {
  AddressSelector,
  groupByBook,
} from "@/components/checkout/AddressSelector";
import {
  CheckoutErrors,
  CheckoutSectionHeader,
  checkoutFieldClassName,
} from "@/components/checkout/CheckoutSection";
import { Loader2 } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import type { User } from "@/contexts/AuthContext";
import { useCountryStates } from "@/hooks/useCountryStates";
import { shipsToOtherCompany } from "@/lib/checkout";
import {
  type AddressFormData,
  addressToFormData,
  formDataToCartAddress,
  isSameAddress,
  isWalletStandIn,
  updateAddressField,
} from "@/lib/utils/address";

export interface AddressSectionHandle {
  /**
   * Settles the address before Place Order reads the cart: waits for any save
   * or saved-address choice still running, then saves what the form shows if
   * the cart does not hold it yet. Resolves with an error when the cart
   * refused it, or when the form holds an address that is not finished.
   *
   * @param readCart reads the cart from the server, given once a wallet may
   *   have written to it. While the cart holds the wallet's address, what the
   *   form shows is saved over it, email included.
   */
  flush: (readCart?: () => Promise<Cart | null>) => Promise<{ error?: string }>;
}

interface AddressSectionProps {
  ref?: Ref<AddressSectionHandle>;
  cart: Cart;
  countries: Country[];
  /** Everything the cart accepts, each entry naming the book it came out of.
   * Empty for a guest, who keeps no book. */
  selectableAddresses: Address[];
  isAuthenticated: boolean;
  signInUrl: string;
  fetchStates: (countryIso: CountryCode) => Promise<State[]>;
  onEmailBlur: (email: string) => Promise<void>;
  /** Resolves with the error when the cart refused the address, or else with
   * the cart that took it. */
  onAutoSave: (data: {
    email: string;
    shipping_address?: CartAddressParams;
    shipping_address_id?: string;
  }) => Promise<{ error?: string; cart?: Cart }>;
  onUpdateSavedAddress?: (
    id: string,
    data: AddressUpdateParams,
  ) => Promise<Address | null>;
  /** False for a digital-only cart: only the email is asked for, and no
   * shipping address is shown or saved. */
  shippingRequired?: boolean;
  errors?: string[];
  saving?: boolean;
  processing?: boolean;
  user?: User | null;
}

const REQUIRED_ADDRESS_FIELDS: (keyof AddressFormData)[] = [
  "last_name",
  "address1",
  "city",
  "postal_code",
  "country_code",
];

function isAddressComplete(address: AddressFormData): boolean {
  return REQUIRED_ADDRESS_FIELDS.every((field) => address[field].trim() !== "");
}

function buildAutoSaveHash(
  email: string,
  address: AddressFormData,
  savedAddressId?: string,
): string {
  if (savedAddressId) {
    return JSON.stringify({ email, shipping_address_id: savedAddressId });
  }
  return JSON.stringify({
    email,
    shipping_address: formDataToCartAddress(address),
  });
}

export function AddressSection({
  ref,
  cart,
  countries,
  selectableAddresses,
  isAuthenticated,
  signInUrl,
  fetchStates,
  onEmailBlur,
  onAutoSave,
  onUpdateSavedAddress,
  shippingRequired = true,
  errors,
  saving,
  processing,
  user,
}: AddressSectionProps) {
  const t = useTranslations("checkout");
  const tc = useTranslations("common");
  const ta = useTranslations("address");

  // Both books are selectable; the company's sites come first because a
  // purchase for the organization usually goes to one of them.
  const offeredAddresses = [
    ...selectableAddresses.filter(
      (address) => address.owner?.type === "company",
    ),
    ...selectableAddresses.filter(
      (address) => address.owner?.type !== "company",
    ),
  ];

  // Determine initial saved address: use the first saved address when the
  // cart doesn't have a shipping address yet (authenticated users), or only
  // one of a company the purchase is no longer for. A company
  // nominates where its deliveries go by default, so that site wins over
  // whichever entry happens to come back first.
  const initialSavedAddress =
    (!cart.shipping_address ||
      isWalletStandIn(cart.shipping_address) ||
      shipsToOtherCompany(cart, selectableAddresses)) &&
    isAuthenticated &&
    offeredAddresses.length > 0
      ? (offeredAddresses.find((address) => address.is_default_shipping) ??
        offeredAddresses[0])
      : undefined;

  const [typedEmail, setTypedEmail] = useState(cart.email || user?.email || "");
  // Lock the email field only once the account email is actually loaded. The
  // server-derived `isAuthenticated` can be true while the AuthContext `user` is
  // still null — during hydration, or after a transient sync is preserved as
  // `stale` — so keying off `isAuthenticated` alone would leave the field
  // disabled and blank, blocking checkout. Gate on the account email instead.
  const accountEmail = isAuthenticated ? user?.email : undefined;
  const hasAccountEmail = !!accountEmail;
  // A locked field shows, and saves, the account email. It is derived rather
  // than copied into state: on a fresh load of checkout the cart has no email
  // yet and `user` arrives after the first render, so state seeded from either
  // would stay empty — a blank, disabled field whose address never saves.
  const email = accountEmail || typedEmail;
  const defaultCountryIso = countries[0]?.iso ?? "";

  // Read through a ref, so a save that answers later sees the cart as it is then.
  const cartRef = useRef(cart);
  cartRef.current = cart;
  // Bumped by every address choice, so a refusal answering an older one is ignored.
  const selectionRef = useRef(0);

  // The form as the cart's own shipping address fills it.
  const cartShipFormData = (): AddressFormData => {
    // Another company's address is left out rather than offered as typed: the
    // order would go to its door.
    const formData = addressToFormData(
      shipsToOtherCompany(cartRef.current, selectableAddresses)
        ? null
        : cartRef.current.shipping_address,
    );
    // Pre-fill country from the market's first country when empty
    if (!formData.country_code && defaultCountryIso) {
      formData.country_code = defaultCountryIso;
    }
    // Pre-fill name from user profile when address has no name yet
    if (!formData.first_name && user?.first_name) {
      formData.first_name = user.first_name;
    }
    if (!formData.last_name && user?.last_name) {
      formData.last_name = user.last_name;
    }
    return formData;
  };

  const [shipAddress, setShipAddress] = useState<AddressFormData>(() =>
    initialSavedAddress
      ? addressToFormData(initialSavedAddress)
      : cartShipFormData(),
  );
  // Held locally so an edit lands in the list without another round-trip.
  const [addresses, setAddresses] = useState(selectableAddresses);
  const addressGroups = groupByBook(addresses, ta("yourAddresses"));
  const addressGroupsHaveEntries = addresses.length > 0;
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const [selectedSavedAddressId, setSelectedSavedAddressId] = useState<
    string | undefined
  >(initialSavedAddress?.id);
  // The form as last set, read by flush: a refused choice is put back before
  // React renders it, and flush has to see what the buyer will see.
  const formRef = useRef({ shipAddress, selectedSavedAddressId });
  const setForm = (
    nextAddress: AddressFormData,
    nextSavedAddressId: string | undefined,
  ) => {
    formRef.current = {
      shipAddress: nextAddress,
      selectedSavedAddressId: nextSavedAddressId,
    };
    setShipAddress(nextAddress);
    setSelectedSavedAddressId(nextSavedAddressId);
  };
  const emailRef = useRef(email);
  emailRef.current = email;
  // The latest save or saved-address choice, for flush to wait on.
  const inFlightRef = useRef<Promise<unknown>>(Promise.resolve());
  const track = <T,>(operation: Promise<T>): Promise<T> => {
    inFlightRef.current = operation;
    return operation;
  };

  const [shipStates, isPendingShip] = useCountryStates(
    shipAddress.country_code,
    fetchStates,
  );

  const lastSavedRef = useRef<string>("");
  const mountAutoSaveFiredRef = useRef(false);
  const processingRef = useRef(processing);
  processingRef.current = processing;

  // The cart a save answers with is held at once: flush continues before React
  // renders it, and would compare the form with the address it replaced.
  const settleSave = useCallback(
    (
      { error, cart: savedCart }: { error?: string; cart?: Cart },
      hash: string,
    ): { error?: string } => {
      if (error) return { error };
      lastSavedRef.current = hash;
      if (savedCart) cartRef.current = savedCart;
      return {};
    },
    [],
  );

  // Resolves with the error when the cart refused the address. Only a save
  // the cart took is remembered, so a refused one is sent again next time.
  // `force` sends an address this form saved last: a saved one whose contents
  // were edited, or one the cart has lost since.
  const tryAutoSave = useCallback(
    async (
      currentEmail: string,
      currentAddress: AddressFormData,
      savedAddrId?: string,
      { force = false }: { force?: boolean } = {},
    ): Promise<{ error?: string }> => {
      if (!currentEmail.trim()) return {};
      if (processingRef.current) return {};

      if (savedAddrId) {
        const hash = buildAutoSaveHash(
          currentEmail,
          currentAddress,
          savedAddrId,
        );
        if (!force && hash === lastSavedRef.current) return {};
        try {
          const result = await onAutoSave({
            email: currentEmail,
            shipping_address_id: savedAddrId,
          });
          return settleSave(result, hash);
        } catch {
          // Allow retry on next blur
          return {};
        }
      }

      if (!isAddressComplete(currentAddress)) return {};

      const hash = buildAutoSaveHash(currentEmail, currentAddress);
      if (!force && hash === lastSavedRef.current) return {};
      try {
        const result = await onAutoSave({
          email: currentEmail,
          shipping_address: formDataToCartAddress(currentAddress),
        });
        return settleSave(result, hash);
      } catch {
        // Allow retry on next blur
        return {};
      }
    },
    [onAutoSave, settleSave],
  );

  // Auto-save the pre-selected saved address once an email is available. The
  // account email can arrive after the buyer has already picked another saved
  // address (or started typing one), so save what the form holds now rather
  // than the initial default.
  useEffect(() => {
    if (mountAutoSaveFiredRef.current) return;
    // A cart that has no address to ship to gives up the mount save for good,
    // so it never fires later over what the buyer has done since.
    if (!shippingRequired) {
      mountAutoSaveFiredRef.current = true;
      return;
    }
    if (!initialSavedAddress || !email.trim()) return;

    mountAutoSaveFiredRef.current = true;
    inFlightRef.current = tryAutoSave(
      email,
      shipAddress,
      selectedSavedAddressId,
    );
  }, [
    shippingRequired,
    initialSavedAddress,
    email,
    shipAddress,
    selectedSavedAddressId,
    tryAutoSave,
  ]);

  const updateShipAddress = (field: keyof AddressFormData, value: string) => {
    selectionRef.current += 1;
    setForm(
      updateAddressField(formRef.current.shipAddress, field, value),
      undefined,
    );
  };

  const handleFieldBlur = () => {
    track(tryAutoSave(email, shipAddress, selectedSavedAddressId));
  };

  // Only fire auto-save when focus leaves the entire form container,
  // not when moving between internal fields.
  const handleContainerBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget)) return;
    handleFieldBlur();
  };

  const handleEmailBlur = () => {
    if (!shippingRequired) {
      track(onEmailBlur(email));
      return;
    }
    // If address is complete, tryAutoSave sends email + address in one call.
    // Only call onEmailBlur (email-only save) when address is incomplete.
    if (isAddressComplete(shipAddress) || selectedSavedAddressId) {
      track(tryAutoSave(email, shipAddress, selectedSavedAddressId));
    } else {
      onEmailBlur(email);
    }
  };

  // Saved address has all fields filled, so it is saved to the cart at once.
  // A refused one goes back to the address the cart still holds: left
  // selected, the order would be placed to the old one under its name.
  const selectSavedAddress = (
    address: Address,
    options?: { force?: boolean },
  ): Promise<{ error?: string }> =>
    track(
      (async () => {
        const selection = ++selectionRef.current;
        setForm(addressToFormData(address), address.id);
        const result = await tryAutoSave(
          email,
          addressToFormData(address),
          address.id,
          options,
        );
        if (result.error && selection === selectionRef.current) {
          const cartAddressId = cartRef.current.shipping_address?.id;
          setForm(
            cartShipFormData(),
            addresses.some((addr) => addr.id === cartAddressId)
              ? cartAddressId
              : undefined,
          );
        }
        return result;
      })(),
    );

  useImperativeHandle(ref, () => ({
    flush: async (readCart) => {
      // A save may start while another is awaited, so wait until none is left.
      // The cart is read after them, as one may replace the wallet's address.
      let serverCart: Cart | null | undefined;
      let operation: Promise<unknown>;
      do {
        operation = inFlightRef.current;
        await operation;
        serverCart = await readCart?.();
      } while (inFlightRef.current !== operation);
      if (serverCart === null) return { error: t("failedToLoadCheckout") };
      const holdsWalletAddress =
        serverCart?.shipping_address?.quick_checkout === true;
      // With no shipping address to settle, only a typed email that has not
      // reached the cart yet is left to send.
      if (!shippingRequired) {
        const currentEmail = emailRef.current.trim();
        if (currentEmail && currentEmail !== cartRef.current.email) {
          await track(onEmailBlur(currentEmail));
        }
        return {};
      }
      const form = formRef.current;
      if (
        !form.selectedSavedAddressId &&
        !isAddressComplete(form.shipAddress)
      ) {
        // With no address on the cart, its requirement says what is missing.
        // With one, the buyer has started replacing it and not finished.
        return (serverCart ?? cartRef.current).shipping_address
          ? { error: t("finishShippingAddress") }
          : {};
      }
      // Nothing to send when the cart already holds what the form shows. The
      // check is made here, not left to the last-save marker, because a form
      // filled from the cart's own address on load was never saved through it.
      const cartAddress = cartRef.current.shipping_address;
      if (
        !holdsWalletAddress &&
        cartAddress &&
        isSameAddress(cartAddress, form.shipAddress)
      ) {
        return {};
      }
      // Without an email nothing is saved, and the wallet's address would stay.
      if (holdsWalletAddress && !emailRef.current.trim()) {
        return { error: t("enterEmail") };
      }
      return track(
        tryAutoSave(
          emailRef.current,
          form.shipAddress,
          form.selectedSavedAddressId,
          { force: holdsWalletAddress },
        ),
      );
    },
  }));

  const handleSelectSavedAddress = (address: Address) => {
    void selectSavedAddress(address);
  };

  const handleSaveEditedAddress = async (
    data: AddressCreateParams,
    id?: string,
  ) => {
    if (!id || !onUpdateSavedAddress) {
      throw new Error("Cannot update address");
    }

    const updatedAddress = await onUpdateSavedAddress(id, data);
    if (!updatedAddress) {
      throw new Error("Failed to update address");
    }

    // Spread onto the existing entry rather than replacing it: the write
    // answers with a plain address, which does not say which book it is in.
    setAddresses((prev) =>
      prev.map((addr) =>
        addr.id === id ? { ...addr, ...updatedAddress } : addr,
      ),
    );
    // The cart may already hold this id, so it is sent anyway: tax has to be
    // asked again for the new contents. A refusal keeps the dialog open.
    const result = await selectSavedAddress(updatedAddress, { force: true });
    if (result.error) {
      throw new Error(t("addressSavedButUnusable", { error: result.error }));
    }
  };

  return (
    <>
      <div className="space-y-8">
        <CheckoutErrors errors={errors} />

        {/* Contact section */}
        <section className="scroll-mt-8 space-y-5">
          <CheckoutSectionHeader
            title={t("contactInformation")}
            action={
              !isAuthenticated && (
                <Link
                  href={signInUrl}
                  className="text-sm leading-5 text-muted-foreground underline underline-offset-2 transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  {t("signIn")}
                </Link>
              )
            }
          />
          <div>
            <Input
              type="email"
              autoComplete="email"
              spellCheck={false}
              id="email"
              required
              value={email}
              onChange={(e) => setTypedEmail(e.target.value)}
              onBlur={handleEmailBlur}
              disabled={hasAccountEmail}
              placeholder={t("emailPlaceholder")}
              aria-label={t("emailAddress")}
              className={checkoutFieldClassName}
            />
            {hasAccountEmail && (
              <p className="mt-2 text-sm font-light text-muted-foreground">
                {t("usingAccountEmail")}
              </p>
            )}
          </div>
        </section>

        {/* Delivery section — a digital-only cart has nothing to ship */}
        {shippingRequired && (
          <section className="scroll-mt-8 space-y-5">
            <CheckoutSectionHeader
              title={t("shippingAddress")}
              description={t("deliveryDescription")}
              action={
                saving && (
                  <span className="flex items-center gap-1.5 text-sm font-light text-muted-foreground">
                    <Loader2
                      aria-hidden="true"
                      className="h-3 w-3 animate-spin motion-reduce:animate-none"
                    />
                    {tc("saving")}
                  </span>
                )
              }
            />
            {isAuthenticated && addressGroupsHaveEntries ? (
              <AddressSelector
                groups={addressGroups}
                currentAddress={shipAddress}
                selectedSavedAddressId={selectedSavedAddressId}
                countries={countries}
                states={shipStates}
                loadingStates={isPendingShip}
                onChange={updateShipAddress}
                onSelectSavedAddress={handleSelectSavedAddress}
                onEditAddress={
                  onUpdateSavedAddress
                    ? (address) => setEditingAddress(address)
                    : undefined
                }
                onFieldBlur={handleFieldBlur}
                idPrefix="ship"
                autoCompleteSection="shipping"
                user={user}
              />
            ) : (
              <div onBlur={handleContainerBlur}>
                <AddressFormFields
                  address={shipAddress}
                  countries={countries}
                  states={shipStates}
                  loadingStates={isPendingShip}
                  onChange={updateShipAddress}
                  idPrefix="ship"
                  autoCompleteSection="shipping"
                />
              </div>
            )}
          </section>
        )}
      </div>

      {/* Edit Address Modal */}
      {editingAddress && (
        <AddressEditModal
          address={editingAddress}
          countries={countries}
          fetchStates={fetchStates}
          onSave={handleSaveEditedAddress}
          onClose={() => setEditingAddress(null)}
          title={ta("editAddress")}
        />
      )}
    </>
  );
}
