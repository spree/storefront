import type { StockLocation } from "@spree/sdk";
import { useTranslations } from "next-intl";

interface PickupLocationProps {
  location: StockLocation;
}

export function PickupLocation({ location }: PickupLocationProps) {
  const t = useTranslations("orderPlaced");
  const cityLine = [
    location.city,
    [location.state_code, location.zipcode].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="mt-2 space-y-1 text-body font-light text-muted-foreground">
      <p className="text-[0.8125rem] leading-4 font-normal text-muted-foreground uppercase">
        {t("pickupLocation")}
      </p>
      <p className="font-normal text-foreground">{location.name}</p>
      {location.address1 && <p>{location.address1}</p>}
      {cityLine && <p>{cityLine}</p>}
      {location.country_name && <p>{location.country_name}</p>}
      {location.pickup_instructions && (
        <p className="text-muted-foreground">{location.pickup_instructions}</p>
      )}
    </div>
  );
}
