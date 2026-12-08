import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${Object.values(values).join(",")}` : key,
}));

import {
  OrderFieldsSection,
  type OrderFieldsSectionHandle,
} from "@/components/checkout/OrderFieldsSection";
import type { CustomFieldDefinition } from "@/types/custom-fields";

const giftMessage: CustomFieldDefinition = {
  id: "cfdef_gift",
  namespace: "checkout",
  key: "gift_message",
  full_key: "checkout.gift_message",
  label: "Gift message",
  field_type: "short_text",
  resource_type: "order",
  validations: {
    required: true,
    min: null,
    max: 200,
    regex: null,
    multiple: false,
    choices: [],
  },
};

const wrapping: CustomFieldDefinition = {
  ...giftMessage,
  id: "cfdef_wrap",
  key: "wrapping",
  full_key: "checkout.wrapping",
  label: "Wrapping",
  field_type: "choice",
  validations: {
    ...giftMessage.validations,
    required: false,
    max: null,
    choices: [
      { value: "paper", label: "Paper" },
      { value: "box", label: "Gift box" },
    ],
  },
};

const giftWrap: CustomFieldDefinition = {
  ...giftMessage,
  id: "cfdef_bool",
  key: "gift_wrap",
  full_key: "checkout.gift_wrap",
  label: "Gift wrap",
  field_type: "boolean",
  validations: { ...giftMessage.validations, required: false, max: null },
};

describe("OrderFieldsSection", () => {
  it("asks for a required field the shopper fills in", () => {
    render(
      <OrderFieldsSection
        definitions={[giftMessage, wrapping]}
        initialValues={{}}
        onSave={vi.fn()}
      />,
    );

    const input = screen.getByLabelText("Gift message");
    expect(input).toBeRequired();
    expect(input).toHaveAttribute("maxLength", "200");
    expect(screen.getByLabelText("optionalField:Wrapping")).not.toBeRequired();
    expect(
      screen.getByRole("option", { name: "Gift box" }),
    ).toBeInTheDocument();
  });

  it("shows what the cart already holds", () => {
    render(
      <OrderFieldsSection
        definitions={[giftMessage]}
        initialValues={{ "checkout.gift_message": "Happy birthday" }}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("Gift message")).toHaveValue("Happy birthday");
  });

  it("shows the requirement next to the field until it is filled in", async () => {
    const user = userEvent.setup();
    render(
      <OrderFieldsSection
        definitions={[giftMessage]}
        initialValues={{}}
        onSave={vi.fn().mockResolvedValue({ success: true })}
        errors={{ "checkout.gift_message": ["Gift message is required"] }}
      />,
    );

    const input = screen.getByLabelText("Gift message");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Gift message is required");

    await user.type(input, "Love you");

    expect(input).not.toHaveAttribute("aria-invalid");
    expect(
      screen.queryByText("Gift message is required"),
    ).not.toBeInTheDocument();
  });

  it("saves a typed value when the shopper leaves the field", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue({ success: true });
    render(
      <OrderFieldsSection
        definitions={[giftMessage]}
        initialValues={{}}
        onSave={onSave}
      />,
    );

    await user.type(screen.getByLabelText("Gift message"), "Love you");
    await user.tab();

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith([
        { key: "checkout.gift_message", value: "Love you" },
      ]),
    );
  });

  it("saves a choice and a checkbox as soon as they are picked", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue({ success: true });
    render(
      <OrderFieldsSection
        definitions={[wrapping, giftWrap]}
        initialValues={{}}
        onSave={onSave}
      />,
    );

    await user.selectOptions(
      screen.getByLabelText("optionalField:Wrapping"),
      "box",
    );
    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith([
        { key: "checkout.wrapping", value: "box" },
      ]),
    );

    await user.click(screen.getByLabelText("optionalField:Gift wrap"));
    await waitFor(() =>
      expect(onSave).toHaveBeenLastCalledWith([
        { key: "checkout.gift_wrap", value: true },
      ]),
    );
  });

  it("flushes what is still unsaved, and nothing once it is saved", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue({ success: true });
    const ref = createRef<OrderFieldsSectionHandle>();
    render(
      <OrderFieldsSection
        ref={ref}
        definitions={[giftMessage]}
        initialValues={{}}
        onSave={onSave}
      />,
    );

    await user.type(screen.getByLabelText("Gift message"), "Love you");
    await expect(ref.current?.flush()).resolves.toBe(true);
    expect(onSave).toHaveBeenCalledTimes(1);

    await expect(ref.current?.flush()).resolves.toBe(true);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("has nothing to write for a field left blank", async () => {
    const onSave = vi.fn();
    const ref = createRef<OrderFieldsSectionHandle>();
    render(
      <OrderFieldsSection
        ref={ref}
        definitions={[giftMessage]}
        initialValues={{}}
        onSave={onSave}
      />,
    );

    await expect(ref.current?.flush()).resolves.toBe(true);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("stops the payment on a refused value and says why next to the field", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue({
      success: false,
      fieldErrors: {
        "checkout.gift_message": ["Gift message is too long"],
      },
    });
    const ref = createRef<OrderFieldsSectionHandle>();
    render(
      <OrderFieldsSection
        ref={ref}
        definitions={[giftMessage]}
        initialValues={{}}
        onSave={onSave}
      />,
    );

    const input = screen.getByLabelText("Gift message");
    await user.type(input, "Way too long");

    let flushed: boolean | undefined;
    await act(async () => {
      flushed = await ref.current?.flush();
    });
    expect(flushed).toBe(false);
    expect(await screen.findByText("Gift message is too long")).toBeVisible();
    expect(input).toHaveAttribute("aria-invalid", "true");

    // Editing the field takes the refusal down until the next save.
    await user.type(input, "!");
    expect(
      screen.queryByText("Gift message is too long"),
    ).not.toBeInTheDocument();
  });

  it("sends a field again after a failed write, even when it reads as before", async () => {
    const user = userEvent.setup();
    const onSave = vi
      .fn()
      .mockResolvedValueOnce({ success: false, fieldErrors: {} })
      .mockResolvedValue({ success: true });
    const ref = createRef<OrderFieldsSectionHandle>();
    render(
      <OrderFieldsSection
        ref={ref}
        definitions={[giftMessage]}
        initialValues={{ "checkout.gift_message": "Hi" }}
        onSave={onSave}
      />,
    );

    const input = screen.getByLabelText("Gift message");
    await user.type(input, "!");
    let flushed: boolean | undefined;
    await act(async () => {
      flushed = await ref.current?.flush();
    });
    expect(flushed).toBe(false);

    // Back to what was last confirmed: the failed write may still have
    // reached the cart, so it is sent again.
    await user.clear(input);
    await user.type(input, "Hi");
    await act(async () => {
      flushed = await ref.current?.flush();
    });
    expect(flushed).toBe(true);
    expect(onSave).toHaveBeenLastCalledWith([
      { key: "checkout.gift_message", value: "Hi" },
    ]);
  });

  it("shows a stored date-time in the shopper's time zone and saves the instant", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue({ success: true });
    const ref = createRef<OrderFieldsSectionHandle>();
    const deliverAt: CustomFieldDefinition = {
      ...giftMessage,
      id: "cfdef_at",
      key: "deliver_at",
      full_key: "checkout.deliver_at",
      label: "Deliver at",
      field_type: "date_time",
      validations: { ...giftMessage.validations, max: null },
    };
    const stored = new Date("2026-12-24T18:30").toISOString();
    render(
      <OrderFieldsSection
        ref={ref}
        definitions={[deliverAt]}
        initialValues={{ "checkout.deliver_at": stored }}
        onSave={onSave}
      />,
    );

    const input = screen.getByLabelText("Deliver at");
    expect(input).toHaveValue("2026-12-24T18:30");

    await user.clear(input);
    await user.type(input, "2026-12-24T18:31");
    await act(async () => {
      await ref.current?.flush();
    });
    expect(onSave).toHaveBeenLastCalledWith([
      {
        key: "checkout.deliver_at",
        value: new Date("2026-12-24T18:31").toISOString(),
      },
    ]);
  });
});
