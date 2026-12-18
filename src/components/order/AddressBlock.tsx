import type { Address } from "@spree/sdk";

interface AddressBlockProps {
  address: Address;
  /** Leave out the name, when a heading beside the block already shows it. */
  hideName?: boolean;
}

export function AddressBlock({ address, hideName }: AddressBlockProps) {
  return (
    <div className="space-y-1.5 text-body font-light text-muted-foreground">
      {!hideName && (
        <p className="font-normal text-foreground">{address.full_name}</p>
      )}
      {address.company && <p>{address.company}</p>}
      <p>{address.address1}</p>
      {address.address2 && <p>{address.address2}</p>}
      <p>
        {[
          address.city,
          [address.state_text, address.postal_code].filter(Boolean).join(" "),
        ]
          .filter(Boolean)
          .join(", ")}
      </p>
      <p>{address.country_name}</p>
      {address.phone && <p>{address.phone}</p>}
    </div>
  );
}
