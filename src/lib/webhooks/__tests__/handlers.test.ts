import type { WebhookEvent } from "@spree/sdk/webhooks";
import type { ReactElement } from "react";
import { render } from "react-email";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Read when the handlers load.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_SITE_URL = "https://shop.example";
});

vi.mock("@/lib/emails/send", () => ({
  sendEmail: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/data/store", () => ({
  getStore: vi.fn().mockResolvedValue({ name: "Spree Store" }),
}));

import { sendEmail } from "@/lib/emails/send";
import {
  handleEmailConfirmation,
  handleOrderCanceled,
  handleOrderFulfilled,
  handleOrderGroupCompleted,
  handleOrderPlaced,
} from "@/lib/webhooks/handlers";

const mockSendEmail = vi.mocked(sendEmail);

let eventSeq = 0;

/**
 * A webhook envelope. Payloads here carry only the fields the handlers read,
 * so they are cast to the event's full type.
 */
function event<Name extends string>(
  name: Name,
  data: Record<string, unknown>,
  metadata: Record<string, unknown> = {},
): WebhookEvent<Name> {
  eventSeq += 1;
  return {
    id: `evt_${eventSeq}`,
    name,
    created_at: new Date().toISOString(),
    data,
    metadata: { spree_version: "6.0.0", ...metadata },
  } as unknown as WebhookEvent<Name>;
}

const order = {
  id: "or_1",
  number: "R100",
  email: "customer@example.com",
  currency: "USD",
  locale: "en",
  total: "10.0",
  items: [],
  fulfillments: [],
};

describe("webhook handlers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("handleOrderPlaced", () => {
    it("sends the order confirmation", async () => {
      await handleOrderPlaced(event("order.placed", order));

      expect(mockSendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "customer@example.com",
          subject: expect.stringContaining("Order Confirmation #R100"),
        }),
      );
    });

    it("skips the email when the event's metadata says not to notify", async () => {
      await handleOrderPlaced(
        event("order.placed", order, { notify_customer: false }),
      );

      expect(mockSendEmail).not.toHaveBeenCalled();
    });
  });

  describe("handleOrderGroupCompleted", () => {
    let groupSeq = 0;

    function orderGroup(overrides: Record<string, unknown> = {}) {
      groupSeq += 1;
      return {
        id: `og_${groupSeq}`,
        number: "R1001",
        email: "customer@example.com",
        currency: "USD",
        item_total: "345.0",
        delivery_total: "20.0",
        discount_total: "0.0",
        tax_total: "9.97",
        total: "374.97",
        shipping_address: { full_name: "Jane Doe", address1: "1 Main St" },
        billing_address: null,
        orders: [
          {
            ...order,
            id: "or_1",
            number: "R1001-1",
            total: "50.67",
            items: [
              {
                id: "li_1",
                name: "Spree Tote Bag",
                quantity: 1,
                currency: "USD",
                price: "45.0",
                total: "45.0",
              },
            ],
            fulfillments: [{ id: "ful_1", delivery_method: { name: "UPS" } }],
          },
          {
            ...order,
            id: "or_2",
            number: "R1001-2",
            total: "324.30",
            items: [
              {
                id: "li_2",
                name: "Seller Jacket",
                quantity: 2,
                currency: "USD",
                price: "150.0",
                total: "300.0",
              },
            ],
          },
        ],
        ...overrides,
      };
    }

    it("sends one confirmation listing every order of the group", async () => {
      await handleOrderGroupCompleted(
        event("order_group.completed", orderGroup()),
      );

      expect(mockSendEmail).toHaveBeenCalledTimes(1);
      const [{ to, subject, react }] = mockSendEmail.mock.calls[0];
      expect(to).toBe("customer@example.com");
      expect(subject).toBe("Spree Store Order Confirmation #R1001");

      const html = await render(react as ReactElement);
      expect(html).toContain("placed as <!-- -->2<!-- --> orders");
      expect(html).toContain("R1001-1");
      expect(html).toContain("R1001-2");
      expect(html).toContain("Spree Tote Bag");
      expect(html).toContain("Seller Jacket");
      expect(html).toContain("$50.67");
      expect(html).toContain("$324.30");
      expect(html).toContain("$374.97");
      expect(html).toContain("Delivery: <!-- -->UPS");
    });

    it("skips the email when the event's metadata says not to notify", async () => {
      await handleOrderGroupCompleted(
        event("order_group.completed", orderGroup(), {
          notify_customer: false,
        }),
      );

      expect(mockSendEmail).not.toHaveBeenCalled();
    });

    it("skips the email when the group has no email", async () => {
      await handleOrderGroupCompleted(
        event("order_group.completed", orderGroup({ email: null })),
      );

      expect(mockSendEmail).not.toHaveBeenCalled();
    });

    it("sends once when a replayed completion re-publishes the event", async () => {
      const group = orderGroup();
      await handleOrderGroupCompleted(event("order_group.completed", group));
      await handleOrderGroupCompleted(event("order_group.completed", group));

      expect(mockSendEmail).toHaveBeenCalledTimes(1);
    });

    it("sends once when two deliveries of the group arrive together", async () => {
      const group = orderGroup();
      await Promise.all([
        handleOrderGroupCompleted(event("order_group.completed", group)),
        handleOrderGroupCompleted(event("order_group.completed", group)),
      ]);

      expect(mockSendEmail).toHaveBeenCalledTimes(1);
    });

    it("sends again after a failed send is retried", async () => {
      const retried = event("order_group.completed", orderGroup());
      mockSendEmail.mockRejectedValueOnce(new Error("provider down"));

      await expect(handleOrderGroupCompleted(retried)).rejects.toThrow();
      await handleOrderGroupCompleted(retried);

      expect(mockSendEmail).toHaveBeenCalledTimes(2);
    });
  });

  describe("handleOrderCanceled", () => {
    it("sends the cancellation email", async () => {
      await handleOrderCanceled(event("order.canceled", order));

      expect(mockSendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Order Canceled #R100"),
        }),
      );
    });

    it("skips the email when the event's metadata says not to notify", async () => {
      await handleOrderCanceled(
        event("order.canceled", order, { notify_customer: false }),
      );

      expect(mockSendEmail).not.toHaveBeenCalled();
    });
  });

  describe("handleOrderFulfilled", () => {
    it("sends the shipment email for fulfilled fulfillments", async () => {
      await handleOrderFulfilled(
        event("order.fulfilled", {
          ...order,
          fulfillments: [
            {
              id: "ful_1",
              number: "H100",
              status: "fulfilled",
              tracking: "1Z999",
              tracking_url: null,
              delivery_method: { name: "UPS" },
              cost: "5.0",
              items: [],
            },
          ],
        }),
      );

      expect(mockSendEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: expect.stringContaining("Shipment Notification #R100"),
        }),
      );
    });

    it("skips the email when nothing was handed over", async () => {
      await handleOrderFulfilled(
        event("order.fulfilled", {
          ...order,
          fulfillments: [{ id: "ful_1", status: "unfulfilled", items: [] }],
        }),
      );

      expect(mockSendEmail).not.toHaveBeenCalled();
    });
  });

  describe("handleEmailConfirmation", () => {
    it("sends the link that confirms the address of who registered a company", async () => {
      await handleEmailConfirmation(
        event("customer.email_confirmation_requested", {
          email: "hana@example.com",
          confirmation_token: "a+b/c==",
          store_id: "store_1",
        }),
      );

      const [{ to, react }] = mockSendEmail.mock.calls[0];
      expect(to).toBe("hana@example.com");
      expect(await render(react as ReactElement)).toContain(
        "https://shop.example/account/confirm-email?token=a%2Bb%2Fc%3D%3D",
      );
    });

    it("sends nothing without a token", async () => {
      await handleEmailConfirmation(
        event("customer.email_confirmation_requested", {
          email: "hana@example.com",
        }),
      );

      expect(mockSendEmail).not.toHaveBeenCalled();
    });
  });
});
