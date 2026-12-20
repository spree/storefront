"use client";

import type { Address, Country, State } from "@spree/sdk";
import {
  type AddressFormData,
  isSameAddress,
} from "@spree/storefront/addresses";
import { useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { AddressFormFields } from "@/components/checkout/AddressFormFields";
import { MapPin } from "@/components/ui/icons";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { User } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

/**
 * A set of saved addresses under the name of the book they came from. A B2B
 * checkout offers the company's sites beside the buyer's own, and the heading
 * is what keeps a warehouse and someone's flat tellable apart in one list.
 */
export interface AddressGroup {
  key: string;
  /** Omitted when there is only one book, which needs no label. */
  heading?: string;
  addresses: Address[];
  /** Company sites belong to the organization's book — correcting one is the
   * account area's job, and the customer endpoint would refuse it. */
  editable: boolean;
}

/**
 * Splits what the cart accepts into the books it came from: the company's
 * sites first, then the buyer's own.
 *
 * Grouped by owner rather than by "company vs mine", so a division's own
 * docks and the headquarters sites it inherits appear under the name of the
 * node that actually holds them. Filing an inherited site under the division
 * tells the buyer it is somewhere it is not.
 *
 * @param personalLabel what to call the buyer's own book, in their language
 */
export function groupByBook(
  addresses: Address[],
  personalLabel: string,
): AddressGroup[] {
  const companyGroups = new Map<string, AddressGroup>();
  const personal: Address[] = [];

  for (const address of addresses) {
    // An address filed in no book at all is nobody's site, so it sits with
    // the buyer's own rather than inventing a group for it.
    const owner = address.owner;
    if (owner?.type !== "company") {
      personal.push(address);
      continue;
    }

    const group = companyGroups.get(owner.id) ?? {
      key: owner.id,
      heading: owner.name ?? undefined,
      addresses: [],
      // The organization's book; the account area curates it, and the
      // customer address endpoint would refuse the write.
      editable: false,
    };
    group.addresses.push(address);
    companyGroups.set(owner.id, group);
  }

  return [
    ...companyGroups.values(),
    {
      key: "personal",
      heading: personalLabel,
      addresses: personal,
      editable: true,
    },
  ];
}

interface AddressSelectorProps {
  groups: AddressGroup[];
  currentAddress: AddressFormData;
  /** The saved address the buyer picked, until they edit the form. */
  selectedSavedAddressId?: string;
  countries: Country[];
  states: State[];
  loadingStates: boolean;
  onChange: (field: keyof AddressFormData, value: string) => void;
  onSelectSavedAddress: (address: Address) => void;
  onEditAddress?: (address: Address) => void;
  onFieldBlur?: () => void;
  idPrefix: string;
  autoCompleteSection?: "shipping" | "billing";
  user?: User | null;
}

export function AddressSelector({
  groups,
  currentAddress,
  selectedSavedAddressId,
  countries,
  states,
  loadingStates,
  onChange,
  onSelectSavedAddress,
  onEditAddress,
  onFieldBlur,
  idPrefix,
  autoCompleteSection,
  user,
}: AddressSelectorProps) {
  const t = useTranslations("address");
  const tc = useTranslations("common");
  const tco = useTranslations("checkout");

  const visibleGroups = useMemo(
    () => groups.filter((group) => group.addresses.length > 0),
    [groups],
  );
  const savedAddresses = useMemo(
    () => visibleGroups.flatMap((group) => group.addresses),
    [visibleGroups],
  );

  // Once the buyer picks "Use a different address", the form stays theirs.
  // Typing an address that resembles a saved one must not swap the form for
  // that entry: the next keystroke may be the apartment line or company that
  // makes it a different address.
  const [choseNewAddress, setChoseNewAddress] = useState(false);

  // Otherwise derive the selection from the form data — no useEffect needed.
  // That covers a cart already holding one of the saved addresses. Only an
  // identical address counts as that entry.
  const matchedAddressId = useMemo(
    () =>
      savedAddresses.find((addr) => isSameAddress(addr, currentAddress))?.id,
    [savedAddresses, currentAddress],
  );

  const selectedAddressId =
    selectedSavedAddressId ??
    (choseNewAddress ? undefined : matchedAddressId) ??
    "new";

  const handleSelectAddress = (addressId: string) => {
    setChoseNewAddress(addressId === "new");
    if (addressId === "new") {
      // Clear form for new address, pre-fill name from user profile
      onChange("first_name", user?.first_name || "");
      onChange("last_name", user?.last_name || "");
      onChange("address1", "");
      onChange("address2", "");
      onChange("city", "");
      onChange("postal_code", "");
      onChange("phone", "");
      onChange("company", "");
      onChange("country_code", "");
      onChange("state_code", "");
      onChange("state_name", "");
    } else {
      const selectedAddress = savedAddresses.find((a) => a.id === addressId);
      if (selectedAddress) {
        onSelectSavedAddress(selectedAddress);
      }
    }
  };

  // Only fire onFieldBlur when focus leaves the entire selector,
  // not when moving between internal elements (e.g. form → saved address radio).
  const handleContainerBlur = useCallback(
    (e: React.FocusEvent<HTMLDivElement>) => {
      if (!onFieldBlur) return;
      if (e.relatedTarget && e.currentTarget.contains(e.relatedTarget)) return;
      onFieldBlur();
    },
    [onFieldBlur],
  );

  const showForm = selectedAddressId === "new" || savedAddresses.length === 0;

  return (
    <div onBlur={handleContainerBlur} className="space-y-4">
      {/* Saved addresses */}
      {savedAddresses.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-[0.8125rem] leading-4 font-normal text-muted-foreground uppercase">
            <MapPin aria-hidden="true" className="h-3.5 w-3.5" />
            {tco("savedAddresses")}
          </div>
          <RadioGroup
            aria-label={tco("savedAddresses")}
            value={selectedAddressId}
            onValueChange={handleSelectAddress}
            className="gap-0 overflow-hidden rounded-none border border-border"
          >
            {visibleGroups.map((group, groupIndex) => {
              // Labelled only when there is a second book to tell it from.
              const showHeading = !!group.heading && visibleGroups.length > 1;

              return (
                <div key={group.key}>
                  {showHeading && (
                    <p
                      className={cn(
                        "bg-muted px-4 py-2 text-[0.8125rem] leading-4 font-normal text-muted-foreground uppercase",
                        groupIndex > 0 && "border-t border-border",
                      )}
                    >
                      {group.heading}
                    </p>
                  )}
                  {group.addresses.map((address, index) => {
                    // A company's own sites all carry its name, which the heading
                    // above already says — so printing it on every row repeats it.
                    // Kept when it differs from the heading, or when there is no
                    // heading to have said it.
                    const company =
                      showHeading && address.company === group.heading
                        ? null
                        : address.company;

                    return (
                      <label
                        key={address.id}
                        className={cn(
                          "flex cursor-pointer items-center justify-between gap-4 px-4 py-4 text-left transition",
                          (showHeading || groupIndex > 0 || index > 0) &&
                            "border-t border-border",
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-4">
                          <RadioGroupItem value={address.id} />
                          <span className="min-w-0">
                            {/* What the site is called in the book it came from —
                            "Dock B", "Home". A company address names no person
                            and carries the company's name, which is already the
                            heading above, so without this two warehouses differ
                            only by their street. */}
                            {address.label && (
                              <span className="block text-body font-light text-foreground">
                                {address.label}
                              </span>
                            )}
                            {(address.full_name || company) && (
                              <span
                                className={cn(
                                  "block text-foreground",
                                  address.label
                                    ? "mt-1 text-sm font-light"
                                    : "text-sm leading-5",
                                )}
                              >
                                {address.full_name}
                                {company && (
                                  <span className="text-muted-foreground">
                                    {address.full_name ? ", " : ""}
                                    {company}
                                  </span>
                                )}
                              </span>
                            )}
                            {/* Joined from the parts that are actually present: a
                            company site names no person, and plenty of countries
                            have no subdivision, so interleaving separators by hand
                            leaves stray commas and double spaces. */}
                            <span className="mt-1 block text-sm font-light text-muted-foreground">
                              {[
                                address.address1,
                                address.address2,
                                address.city,
                                [
                                  address.state_text || address.state_name,
                                  address.postal_code,
                                ]
                                  .filter(Boolean)
                                  .join(" "),
                                address.country_name,
                              ]
                                .filter(Boolean)
                                .join(", ")}
                            </span>
                          </span>
                        </span>
                        {onEditAddress && group.editable && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              onEditAddress(address);
                            }}
                            className="shrink-0 text-sm font-light text-muted-foreground underline underline-offset-2 transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                          >
                            {tc("edit")}
                          </button>
                        )}
                      </label>
                    );
                  })}
                </div>
              );
            })}

            {/* Use a different address option */}
            <label className="flex cursor-pointer items-center justify-between gap-4 border-t border-border px-4 py-4 text-left transition">
              <span className="flex min-w-0 items-center gap-4">
                <RadioGroupItem value="new" />
                <span className="block text-body font-light text-foreground">
                  {t("useDifferentAddress")}
                </span>
              </span>
            </label>
          </RadioGroup>
        </div>
      )}

      {/* Address form (shown when "new" is selected or no saved addresses) */}
      {showForm && (
        <AddressFormFields
          address={currentAddress}
          countries={countries}
          states={states}
          loadingStates={loadingStates}
          onChange={onChange}
          idPrefix={idPrefix}
          autoCompleteSection={autoCompleteSection}
        />
      )}
    </div>
  );
}
