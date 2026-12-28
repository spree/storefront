import type { CustomField, Order, OrderGroup } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import { pickupLocation, summaryLines, toPurchase } from "../purchase";

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: "or_1",
    number: "R1033-1",
    email: "shopper@example.com",
    currency: "USD",
    items: [],
    fulfillments: [],
    payments: [],
    discounts: [],
    fees: [],
    billing_address: null,
    shipping_address: null,
    gift_card: null,
    market: null,
    item_total: "7.0",
    display_item_total: "$7.00",
    delivery_total: "5.0",
    display_delivery_total: "$5.00",
    discount_total: "0.0",
    display_discount_total: "$0.00",
    tax_total: "0.0",
    display_tax_total: "$0.00",
    total: "12.0",
    display_total: "$12.00",
    gift_card_total: "0.0",
    display_gift_card_total: "$0.00",
    store_credit_total: "0.0",
    display_store_credit_total: "$0.00",
    amount_due: "0.0",
    display_amount_due: "$0.00",
    ...overrides,
  } as Order;
}

function lineItem(id: string, name: string) {
  return { id, name, quantity: 1, total: "7.0", currency: "USD" };
}

describe("toPurchase", () => {
  it("lists each filled order field once, however many orders carry it", () => {
    const field = (
      key: string,
      display_value: string,
      field_type = "short_text",
    ) =>
      ({
        id: `cf_${key}`,
        key,
        label: key,
        field_type,
        value: display_value,
        display_value,
      }) as CustomField;
    const gift = field("checkout.gift_message", "Love you");
    const fields = [
      gift,
      field("checkout.note", " "),
      field("checkout.data", "{}", "json"),
    ];

    expect(toPurchase(order({ custom_fields: fields })).custom_fields).toEqual([
      gift,
    ]);
    expect(
      toPurchase({
        ...order(),
        orders: [
          order({ custom_fields: fields }),
          order({ id: "or_2", custom_fields: fields }),
        ],
      } as unknown as OrderGroup).custom_fields,
    ).toEqual([gift]);
    expect(toPurchase(order()).custom_fields).toEqual([]);

    // Changed on one seller's order since the split.
    const changed = field("checkout.gift_message", "Miss you");
    expect(
      toPurchase({
        ...order(),
        orders: [
          order({ custom_fields: [gift] }),
          order({ id: "or_2", custom_fields: [changed] }),
        ],
      } as unknown as OrderGroup).custom_fields,
    ).toEqual([gift, changed]);
  });

  it("reads a single-seller checkout straight off the order", () => {
    const single = order({
      items: [lineItem("li_1", "Apple")] as Order["items"],
    });

    const purchase = toPurchase(single);

    expect(purchase.split).toBe(false);
    expect(purchase.number).toBe("R1033-1");
    expect(purchase.segments).toHaveLength(1);
    expect(
      purchase.segments.flatMap((segment) => segment.items).map((i) => i.name),
    ).toEqual(["Apple"]);
    // The order's own figures, untouched — no re-derivation when there is
    // nothing to roll up.
    expect(purchase.totals).toBe(single);
  });

  const group: OrderGroup = {
    id: "ogrp_1",
    number: "R1033",
    email: "shopper@example.com",
    currency: "USD",
    item_total: "10.5",
    display_item_total: "$10.50",
    total: "20.5",
    display_total: "$20.50",
    fulfillment_status: "unfulfilled",
    payment_status: "paid",
    completed_at: "2026-10-09T11:44:07.334Z",
    billing_address: null,
    shipping_address: null,
    orders: [
      order({
        id: "or_1",
        number: "R1033-1",
        items: [lineItem("li_1", "Apple")] as Order["items"],
        fulfillments: [{ id: "ful_1" }] as Order["fulfillments"],
      }),
      order({
        id: "or_2",
        number: "R1033-2",
        items: [lineItem("li_2", "Potato")] as Order["items"],
        fulfillments: [{ id: "ful_2" }] as Order["fulfillments"],
        item_total: "3.5",
        display_item_total: "$3.50",
        total: "8.5",
        display_total: "$8.50",
        tax_total: "1.25",
      }),
    ],
  } as OrderGroup;

  it("keeps every seller's items when the checkout split", () => {
    const purchase = toPurchase(group);

    expect(purchase.split).toBe(true);
    expect(purchase.number).toBe("R1033");
    expect(
      purchase.segments.flatMap((segment) => segment.items).map((i) => i.name),
    ).toEqual(["Apple", "Potato"]);
    expect(purchase.segments.map((segment) => segment.number)).toEqual([
      "R1033-1",
      "R1033-2",
    ]);
    expect(purchase.fulfillments).toHaveLength(2);
  });

  // A seller order's address can be corrected after checkout, so each
  // segment reads its own rather than the group's checkout-time snapshot.
  it("keeps each seller order's own shipping address", () => {
    const corrected = { full_name: "Corrected" } as Order["shipping_address"];
    const purchase = toPurchase({
      ...group,
      orders: [
        group.orders[0],
        { ...group.orders[1], shipping_address: corrected },
      ],
    });

    expect(
      purchase.segments.map((segment) => segment.shipping_address),
    ).toEqual([null, corrected]);
  });

  // The group serializes no reference of its own; the split copies the cart's
  // onto every child, so the summary reads it off one of them.
  it("carries the purchase-order reference, split or not", () => {
    expect(toPurchase(order({ po_number: "PO-2026-0418" })).po_number).toBe(
      "PO-2026-0418",
    );
    expect(
      toPurchase({
        ...group,
        orders: group.orders.map((child) => ({
          ...child,
          po_number: "PO-2026-0418",
        })),
      }).po_number,
    ).toBe("PO-2026-0418");
    expect(toPurchase(group).po_number).toBeNull();
  });

  // The group rolls its children's figures up itself — and the payment-side
  // ones (gift card, store credit, amount due) exist only on the group.
  it("takes the totals from the group itself", () => {
    const { totals } = toPurchase(group);

    expect(totals).toBe(group);
  });

  // A split checkout's payment belongs to the group; each child serializes an
  // empty list, so rolling those up would say the customer never paid.
  it("shows the payment the group holds, and nothing when it holds none", () => {
    const paid = {
      ...group,
      payments: [{ id: "py_1", status: "completed" }],
    } as unknown as OrderGroup;

    expect(toPurchase(paid).payments).toHaveLength(1);
    expect(toPurchase(group).payments).toEqual([]);
  });

  // A pickup is collected from the counter the API names, which can differ
  // from the stock location a ship-to-store order leaves from.
  describe("pickup", () => {
    const counter = { id: "sloc_1", name: "Shop location" };
    const warehouse = { id: "sloc_2", name: "Back warehouse" };
    const pickup = {
      id: "ful_p",
      delivery_method: { name: "Store Pickup", pickup: true },
      stock_location: warehouse,
      pickup_location: counter,
    } as unknown as Order["fulfillments"][number];
    const shipped = {
      id: "ful_s",
      delivery_method: { name: "Standard", pickup: false },
      stock_location: counter,
      pickup_location: null,
    } as unknown as Order["fulfillments"][number];

    it("names the pickup location, not the stock location it ships from", () => {
      expect(pickupLocation(pickup)).toBe(counter);
      expect(pickupLocation(shipped)).toBeNull();
    });

    it("is pickup-only when every delivery is collected", () => {
      expect(toPurchase(order({ fulfillments: [pickup] })).pickup_only).toBe(
        true,
      );
      expect(
        toPurchase(order({ fulfillments: [pickup, shipped] })).pickup_only,
      ).toBe(false);
      expect(toPurchase(order()).pickup_only).toBe(false);
    });
  });
});

describe("summaryLines", () => {
  const discount = (label: string, amount: string | null) => ({
    label,
    amount,
    kind: "manual",
  });
  const fee = (label: string, amount: string | null) => ({
    label,
    amount,
    kind: "duty",
  });

  it("lists an order's manual discounts and fees", () => {
    const placed = order({
      fees: [fee("Duty", "5.00")] as Order["fees"],
      manual_discounts: [discount("Goodwill", "-10.00")],
    } as Partial<Order>);

    expect(summaryLines(placed)).toEqual({
      manualDiscounts: [{ label: "Goodwill", amount: "-10.00" }],
      fees: [{ label: "Duty", amount: "5.00" }],
    });
  });

  it("sums rows that share a label, across a group's orders", () => {
    const group = {
      id: "og_1",
      number: "R1033",
      currency: "USD",
      orders: [
        order({
          manual_discounts: [discount("Goodwill", "-3.33")],
          fees: [fee("Duty", "2.50")] as Order["fees"],
        } as Partial<Order>),
        order({
          id: "or_2",
          manual_discounts: [discount("Goodwill", "-6.67")],
          fees: [fee("Duty", "2.50")] as Order["fees"],
        } as Partial<Order>),
      ],
    } as unknown as OrderGroup;

    expect(summaryLines(group)).toEqual({
      manualDiscounts: [{ label: "Goodwill", amount: "-10.00" }],
      fees: [{ label: "Duty", amount: "5.00" }],
    });
  });

  it("shows nothing when the API sends no manual discounts or hides prices", () => {
    expect(summaryLines(order())).toEqual({ manualDiscounts: [], fees: [] });
    expect(
      summaryLines(
        order({
          fees: [fee("Duty", null)] as Order["fees"],
        }),
      ),
    ).toEqual({ manualDiscounts: [], fees: [] });
  });
});

describe("toPurchase failed payments", () => {
  function payment(id: string, status: string, sourceType = "credit_card") {
    return { id, status, source_type: sourceType, amount: "12.0" };
  }

  function withPayments(
    payments: ReturnType<typeof payment>[],
    amountDue: string | null = "12.0",
  ) {
    return toPurchase(
      order({
        payments: payments as unknown as Order["payments"],
        amount_due: amountDue,
      }),
    );
  }

  it("names the latest declined payment of an unpaid order", () => {
    const purchase = withPayments([
      payment("py_1", "failed"),
      payment("py_2", "failed"),
    ]);

    expect(purchase.failedPayment?.id).toBe("py_2");
    expect(purchase.payments).toEqual([]);
  });

  it("leaves out a declined attempt the customer then paid past", () => {
    const purchase = withPayments(
      [payment("py_1", "failed"), payment("py_2", "completed")],
      "0.0",
    );

    expect(purchase.failedPayment).toBeNull();
    expect(purchase.payments.map((p) => p.id)).toEqual(["py_2"]);
  });

  it("does not report a failure while another card is authorized", () => {
    const purchase = withPayments([
      payment("py_1", "failed"),
      payment("py_2", "pending"),
    ]);

    expect(purchase.failedPayment).toBeNull();
  });

  it("reports a declined card next to store credit that paid part", () => {
    const purchase = withPayments([
      payment("py_1", "completed", "store_credit"),
      payment("py_2", "failed"),
    ]);

    expect(purchase.failedPayment?.id).toBe("py_2");
    expect(purchase.payments.map((p) => p.id)).toEqual(["py_1"]);
  });

  it("leaves void and invalid payments out of the list", () => {
    const purchase = withPayments(
      [
        payment("py_1", "void"),
        payment("py_2", "invalid"),
        payment("py_3", "completed"),
      ],
      "0.0",
    );

    expect(purchase.payments.map((p) => p.id)).toEqual(["py_3"]);
    expect(purchase.failedPayment).toBeNull();
  });
});
