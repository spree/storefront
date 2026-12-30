import { formatMoney, type Order, type OrderGroup } from "@spree/sdk";
import type { WebhookEvent } from "@spree/sdk/webhooks";
import { createElement } from "react";
import { EMAIL_CONFIRMATION_PATH } from "@/lib/companies";
import { getStore } from "@/lib/data/store";
import { DataRequestConfirmationEmail } from "@/lib/emails/data-request-confirmation";
import { EmailConfirmationEmail } from "@/lib/emails/email-confirmation";
import { OrderCanceledEmail } from "@/lib/emails/order-canceled";
import { OrderConfirmationEmail } from "@/lib/emails/order-confirmation";
import { PasswordResetEmail } from "@/lib/emails/password-reset";
import { sendEmail } from "@/lib/emails/send";
import { ShipmentShippedEmail } from "@/lib/emails/shipment-shipped";
import { getStoreUrl } from "@/lib/store";

const SITE_URL = getStoreUrl();

if (!SITE_URL && process.env.NODE_ENV === "production") {
  console.warn(
    "[webhooks] NEXT_PUBLIC_SITE_URL is not set — email links will be broken",
  );
}

/**
 * Idempotency guard — prevents duplicate email sends when Spree retries
 * a webhook delivery (timeout, lost response, etc.).
 *
 * Call `isAlreadyProcessed(id)` before sending. Call `markProcessed(id)`
 * only after the email is successfully sent. This way, failed sends
 * are retried on the next webhook delivery attempt.
 */
const PROCESSED_EVENTS = new Set<string>();
const MAX_PROCESSED_EVENTS = 10_000;

function isAlreadyProcessed(eventId: string): boolean {
  return PROCESSED_EVENTS.has(eventId);
}

function markProcessed(eventId: string): void {
  if (PROCESSED_EVENTS.size >= MAX_PROCESSED_EVENTS) {
    const first = PROCESSED_EVENTS.values().next().value;
    if (first) PROCESSED_EVENTS.delete(first);
  }
  PROCESSED_EVENTS.add(eventId);
}

function unmarkProcessed(eventId: string): void {
  PROCESSED_EVENTS.delete(eventId);
}

/** Formats an order amount in the order's currency and language. */
function orderMoney(order: Order, amount: string | null | undefined): string {
  return formatMoney(amount, order.currency, order.locale);
}

/**
 * False when whoever placed or canceled the order, or completed the group,
 * asked for the customer not to be emailed: an admin placing a draft
 * silently, or each child order of a split marketplace checkout, which
 * `order_group.completed` announces once instead. Spree sends it in the
 * event's metadata, not in the record.
 */
function notifiesCustomer(event: { metadata: Record<string, unknown> }) {
  return event.metadata.notify_customer !== false;
}

/** The confirmation email's rows for an order's line items. */
function confirmationItems(order: Order) {
  return (order.items || []).map((item) => ({
    name: item.name,
    slug: item.slug,
    quantity: item.quantity,
    options_text: item.options_text,
    display_price: formatMoney(item.price, item.currency, order.locale, {
      unitPrice: true,
    }),
    display_total: orderMoney(order, item.total),
    thumbnail_url: item.thumbnail_url,
  }));
}

/** The delivery method's name when every fulfillment uses the same one. */
function singleDeliveryMethodName(order: Order): string | undefined {
  const names = [
    ...new Set(
      (order.fulfillments ?? [])
        .map((f) => f.delivery_method?.name)
        .filter((name): name is string => Boolean(name)),
    ),
  ];
  return names.length === 1 ? names[0] : undefined;
}

/**
 * Handle order.placed webhook — send order confirmation email.
 */
export async function handleOrderPlaced(event: WebhookEvent<"order.placed">) {
  if (isAlreadyProcessed(event.id)) return;
  const order = event.data;
  if (!order.email || !notifiesCustomer(event)) return;
  const { name: storeName } = await getStore(order.locale ?? undefined);

  const customerName =
    order.shipping_address?.full_name || order.billing_address?.full_name || "";

  await sendEmail({
    to: order.email,
    subject: `${storeName} Order Confirmation #${order.number}`,
    react: createElement(OrderConfirmationEmail, {
      storeName,
      orderNumber: order.number,
      customerName,
      items: confirmationItems(order),
      displayItemTotal: orderMoney(order, order.item_total),
      displayDeliveryTotal: orderMoney(order, order.delivery_total),
      displayDiscountTotal: order.discount_total
        ? orderMoney(order, order.discount_total)
        : undefined,
      displayTaxTotal: orderMoney(order, order.tax_total),
      displayTotal: orderMoney(order, order.total),
      shippingAddress: order.shipping_address ?? undefined,
      billingAddress: order.billing_address ?? undefined,
      deliveryMethodName: singleDeliveryMethodName(order),
    }),
  });

  markProcessed(event.id);
}

/**
 * Handle order_group.completed webhook — send one confirmation email for a
 * split checkout.
 *
 * A marketplace cart that spans several sellers is placed as an order group
 * with one order per seller. Spree places every child order silently and
 * announces the purchase once, with `order_group.completed`, after all of
 * them are placed. The email lists each order with its own items and totals,
 * under the group's number and totals.
 *
 * Completing the cart again (an idempotent replay) re-publishes the event
 * under a new event id, often while the first delivery is still sending. So
 * the group id is claimed before the send, which keeps a second delivery to
 * this instance from sending too, and released if the send fails, so a retry
 * still goes out.
 */
export async function handleOrderGroupCompleted(
  event: WebhookEvent<"order_group.completed">,
) {
  const group: OrderGroup = event.data;
  const groupKey = `order_group:${group.id}`;
  if (isAlreadyProcessed(event.id) || isAlreadyProcessed(groupKey)) return;
  const email = group.email;
  if (!email || !notifiesCustomer(event)) return;

  // A group has no language of its own; its orders share the checkout's.
  const locale = group.orders?.[0]?.locale ?? undefined;
  markProcessed(groupKey);
  try {
    await sendOrderGroupConfirmation(group, email, locale);
  } catch (error) {
    unmarkProcessed(groupKey);
    throw error;
  }

  markProcessed(event.id);
}

async function sendOrderGroupConfirmation(
  group: OrderGroup,
  email: string,
  locale: NonNullable<Order["locale"]> | undefined,
) {
  const orders = group.orders ?? [];
  const groupMoney = (amount: string | null | undefined) =>
    formatMoney(amount, group.currency, locale);
  const { name: storeName } = await getStore(locale);

  const customerName =
    group.shipping_address?.full_name || group.billing_address?.full_name || "";

  await sendEmail({
    to: email,
    subject: `${storeName} Order Confirmation #${group.number}`,
    react: createElement(OrderConfirmationEmail, {
      storeName,
      orderNumber: group.number,
      customerName,
      items: [],
      orders: orders.map((order) => ({
        number: order.number,
        items: confirmationItems(order),
        displayTotal: orderMoney(order, order.total),
        deliveryMethodName: singleDeliveryMethodName(order),
      })),
      displayItemTotal: groupMoney(group.item_total),
      displayDeliveryTotal: groupMoney(group.delivery_total),
      displayDiscountTotal: group.discount_total
        ? groupMoney(group.discount_total)
        : undefined,
      displayTaxTotal: groupMoney(group.tax_total),
      displayTotal: groupMoney(group.total),
      shippingAddress: group.shipping_address ?? undefined,
      billingAddress: group.billing_address ?? undefined,
    }),
  });
}

/**
 * Handle order.canceled webhook — send cancellation email.
 */
export async function handleOrderCanceled(
  event: WebhookEvent<"order.canceled">,
) {
  if (isAlreadyProcessed(event.id)) return;
  const order = event.data;
  if (!order.email || !notifiesCustomer(event)) return;
  const { name: storeName } = await getStore(order.locale ?? undefined);

  const customerName =
    order.shipping_address?.full_name || order.billing_address?.full_name || "";

  await sendEmail({
    to: order.email,
    subject: `${storeName} Order Canceled #${order.number}`,
    react: createElement(OrderCanceledEmail, {
      storeName,
      orderNumber: order.number,
      customerName,
      items: (order.items || []).map((item) => ({
        name: item.name,
        slug: item.slug,
        quantity: item.quantity,
        options_text: item.options_text,
        display_total: orderMoney(order, item.total),
        thumbnail_url: item.thumbnail_url,
      })),
      displayTotal: orderMoney(order, order.total),
    }),
  });

  markProcessed(event.id);
}

/**
 * Handle order.fulfilled webhook — send shipment notification email.
 *
 * We subscribe to order.fulfilled (not fulfillment.fulfilled) because the
 * order payload includes the email, customer name, and all fulfillment details.
 */
export async function handleOrderFulfilled(
  event: WebhookEvent<"order.fulfilled">,
) {
  if (isAlreadyProcessed(event.id)) return;
  const order = event.data;
  if (!order.email) return;

  const customerName =
    order.shipping_address?.full_name || order.billing_address?.full_name || "";

  // Build shipment data from the order's fulfillments
  const shipments = (order.fulfillments || [])
    .filter((f) => f.status === "fulfilled" || f.status === "delivered")
    .map((fulfillment) => {
      // Map fulfillment items back to line items for display data
      const shippedItems = (fulfillment.items || []).map((fi) => {
        const lineItem = order.items?.find(
          (li) => li.id === fi.item_id || li.variant_id === fi.variant_id,
        );
        return {
          name: lineItem?.name || "Item",
          slug: lineItem?.slug,
          quantity: fi.quantity,
          options_text: lineItem?.options_text,
          thumbnail_url: lineItem?.thumbnail_url,
        };
      });

      return {
        number: fulfillment.number,
        tracking: fulfillment.tracking,
        tracking_url: fulfillment.tracking_url,
        delivery_method_name:
          fulfillment.delivery_method?.name || "Standard Shipping",
        display_cost: orderMoney(order, fulfillment.cost),
        items: shippedItems,
      };
    });

  if (shipments.length === 0) return;
  const { name: storeName } = await getStore(order.locale ?? undefined);

  await sendEmail({
    to: order.email,
    subject: `${storeName} Shipment Notification #${order.number}`,
    react: createElement(ShipmentShippedEmail, {
      storeName,
      orderNumber: order.number,
      customerName,
      shipments,
    }),
  });

  markProcessed(event.id);
}

/**
 * Handle customer.password_reset_requested webhook — send password reset email.
 *
 * The payload contains { email, reset_token, redirect_url }.
 * redirect_url is the storefront page where the customer enters their new password,
 * already validated against allowed origins by the Spree API.
 */
export async function handlePasswordReset(
  event: WebhookEvent<"customer.password_reset_requested">,
) {
  if (isAlreadyProcessed(event.id)) return;
  const { email, reset_token, redirect_url } = event.data;
  if (!email || !reset_token) return;

  // Build the reset URL by appending the token to the redirect_url.
  // If no redirect_url was provided (e.g. no allowed origins configured),
  // fall back to the storefront's reset-password page.
  if (!SITE_URL) {
    throw new Error(
      "Missing NEXT_PUBLIC_SITE_URL configuration — cannot build password reset link",
    );
  }
  const { name: storeName } = await getStore();
  const url = new URL(redirect_url ?? "/account/reset-password", SITE_URL);
  url.searchParams.set("token", reset_token);
  const resetUrl = url.toString();

  await sendEmail({
    to: email,
    subject: `${storeName} Password Reset`,
    react: createElement(PasswordResetEmail, {
      storeName,
      resetUrl,
    }),
  });

  markProcessed(event.id);
}

/**
 * Handle customer.email_confirmation_requested webhook — send the link that
 * confirms a customer's address. Spree asks for it when a company they
 * registered waits for that, or when the store wants it before they sign in.
 */
export async function handleEmailConfirmation(
  event: WebhookEvent<"customer.email_confirmation_requested">,
) {
  if (isAlreadyProcessed(event.id)) return;
  const { email, confirmation_token } = event.data;
  if (!email || !confirmation_token) return;

  if (!SITE_URL) {
    throw new Error(
      "Missing NEXT_PUBLIC_SITE_URL configuration — cannot build email confirmation link",
    );
  }
  const { name: storeName } = await getStore();
  const url = new URL(EMAIL_CONFIRMATION_PATH, SITE_URL);
  url.searchParams.set("token", confirmation_token);

  await sendEmail({
    to: email,
    subject: `${storeName} Confirm Your Email Address`,
    react: createElement(EmailConfirmationEmail, {
      storeName,
      confirmUrl: url.toString(),
    }),
  });

  markProcessed(event.id);
}

/**
 * Handle data_request.confirmation_requested webhook — ask the customer to
 * confirm a data request they raised. Spree acts on it only once someone
 * reading mail at this address confirms it.
 *
 * redirect_url is the storefront page that confirms the request, already
 * validated against allowed origins by the Spree API.
 */
export async function handleDataRequestConfirmation(
  event: WebhookEvent<"data_request.confirmation_requested">,
) {
  if (isAlreadyProcessed(event.id)) return;
  const { email, confirmation_token, redirect_url, kind } = event.data;
  if (!email || !confirmation_token) return;

  if (!SITE_URL) {
    throw new Error(
      "Missing NEXT_PUBLIC_SITE_URL configuration — cannot build data request confirmation link",
    );
  }
  const { name: storeName } = await getStore();
  const url = new URL(
    redirect_url ?? "/account/data-requests/confirm",
    SITE_URL,
  );
  url.searchParams.set("token", confirmation_token);
  const erasure = kind === "erasure";

  await sendEmail({
    to: email,
    subject: `${storeName} ${erasure ? "Confirm Your Erasure Request" : "Confirm Your Data Request"}`,
    react: createElement(DataRequestConfirmationEmail, {
      storeName,
      confirmUrl: url.toString(),
      // The email has copy for these two kinds only.
      kind: erasure ? "erasure" : "access",
    }),
  });

  markProcessed(event.id);
}
