"use client";

import type { Address, CurrencyCode, Fulfillment } from "@spree/sdk";
import { useLocale, useTranslations } from "next-intl";
import {
  AccountInfoBlock,
  AccountMessage,
  AccountPill,
  accountEyebrowClassName,
  accountTextLinkClassName,
} from "@/components/account/AccountUi";
import { AddressBlock } from "@/components/order/AddressBlock";
import { CircleAlert, ExternalLink } from "@/components/ui/icons";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { formatDate, getStatusLabel } from "@/lib/utils/format";

interface FulfillmentBlockProps {
  fulfillment: Fulfillment;
  /** Shown when this parcel goes somewhere other than the order's address. */
  shipAddress: Address | null;
  currency: CurrencyCode;
  /** Units in this parcel. */
  itemQuantity: number;
}

// Statuses that no longer wait for tracking details; the 5.6 `shipped` too,
// for orders saved before the upgrade.
const HANDED_OVER_STATUSES = new Set([
  "canceled",
  "fulfilled",
  "delivered",
  "shipped",
]);

/** One parcel of a placed order: how it ships, its tracking and its status. */
export function FulfillmentBlock({
  fulfillment,
  shipAddress,
  currency,
  itemQuantity,
}: FulfillmentBlockProps) {
  const t = useTranslations("orders");
  const locale = useLocale();
  const formatMoney = useFormatMoney();
  const awaitingTracking =
    !HANDED_OVER_STATUSES.has(fulfillment.status) && !fulfillment.tracking;

  return (
    <div className="border border-border p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className={accountEyebrowClassName}>
            {t("shipment")} {fulfillment.number}
          </p>
          <h3 className="mt-2 text-body font-light text-foreground">
            {fulfillment.delivery_method?.name || t("canceled")}
          </h3>
          {fulfillment.stock_location && (
            <p className="mt-1 text-body font-light text-muted-foreground">
              {t("shippedFrom", { location: fulfillment.stock_location.name })}
            </p>
          )}
        </div>
        <AccountPill>{getStatusLabel(fulfillment.status, t)}</AccountPill>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {fulfillment.cost !== null && (
          <AccountInfoBlock
            label={t("shippingCost")}
            value={formatMoney(fulfillment.cost, currency)}
          />
        )}
        <AccountInfoBlock
          label={t("trackingNumber")}
          value={
            fulfillment.tracking ||
            (awaitingTracking ? t("noTrackingInfo") : "—")
          }
        />
        <AccountInfoBlock label={t("itemsInShipment")} value={itemQuantity} />
        {fulfillment.fulfilled_at && (
          <AccountInfoBlock
            label={t("fulfilledOn")}
            value={formatDate(fulfillment.fulfilled_at, "-", locale)}
          />
        )}
        {shipAddress && (
          <AccountInfoBlock
            label={t("deliveryAddress")}
            value={<AddressBlock address={shipAddress} />}
          />
        )}
      </div>

      {fulfillment.status === "canceled" && !fulfillment.fulfilled_at && (
        <AccountMessage tone="error" className="mt-4">
          <CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{t("shipmentCanceledRefund")}</p>
        </AccountMessage>
      )}

      {fulfillment.status !== "canceled" && fulfillment.tracking_url && (
        <a
          href={fulfillment.tracking_url}
          target="_blank"
          rel="noopener noreferrer"
          className={`${accountTextLinkClassName} mt-4`}
        >
          <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
          {t("trackItems")}
        </a>
      )}
    </div>
  );
}
