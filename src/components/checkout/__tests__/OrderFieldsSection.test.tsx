import type { CustomFieldDefinition } from "@spree/sdk";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${Object.values(values).join(",")}` : key,
}));

import {
  OrderFieldsSection,
  type OrderFieldsSectionHandle,
} from "@/components/checkout/OrderFieldsSection";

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
        country="us"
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
        country="us"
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
        country="us"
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

  it("shows the requirement under a box that was ticked and cleared", async () => {
    const user = userEvent.setup();
    render(
      <OrderFieldsSection
        country="us"
        definitions={[giftWrap]}
        initialValues={{ "checkout.gift_wrap": false }}
        onSave={vi.fn().mockResolvedValue({ success: true })}
        errors={{ "checkout.gift_wrap": ["Tick the box"] }}
      />,
    );

    expect(screen.getByText("Tick the box")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox"));
    expect(screen.queryByText("Tick the box")).toBeNull();
    await user.click(screen.getByRole("checkbox"));
    expect(screen.getByText("Tick the box")).toBeInTheDocument();
  });

  it("shows what a rule says about a filled in field until it changes", async () => {
    const user = userEvent.setup();
    const ref = createRef<OrderFieldsSectionHandle>();
    const section = (errors?: Record<string, string[]>) => (
      <OrderFieldsSection
        country="us"
        ref={ref}
        definitions={[giftMessage]}
        initialValues={{}}
        onSave={vi.fn().mockResolvedValue({ success: true })}
        errors={errors}
      />
    );
    const { rerender } = render(section());

    const input = screen.getByLabelText("Gift message");
    await user.type(input, "Love");
    await act(async () => {
      await ref.current?.flush();
    });
    // What Pay Now hands back once the cart holds the value.
    rerender(section({ "checkout.gift_message": ["Sign the message"] }));

    expect(input).toHaveAccessibleDescription("Sign the message");
    expect(input).toHaveAttribute("aria-invalid", "true");

    await user.type(input, ", Ana");
    expect(screen.queryByText("Sign the message")).toBeNull();

    // The rule was about the text, not about an empty field.
    await user.clear(input);
    expect(screen.queryByText("Sign the message")).toBeNull();
  });

  it("shows what is wrong with an answer saved after Pay Now sent another", async () => {
    const user = userEvent.setup();
    const ref = createRef<OrderFieldsSectionHandle>();
    const onSave = vi.fn().mockResolvedValue({ success: true });
    const section = (errors?: Record<string, string[]>) => (
      <OrderFieldsSection
        country="us"
        ref={ref}
        definitions={[giftMessage]}
        initialValues={{}}
        onSave={onSave}
        errors={errors}
      />
    );
    const { rerender } = render(section());

    const input = screen.getByLabelText("Gift message");
    await user.type(input, "Love");
    await act(async () => {
      await ref.current?.flush();
    });
    // The fields stay open while Pay Now reads the cart, which by then holds
    // the empty answer.
    await user.clear(input);
    await user.tab();
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
    rerender(
      section({ "checkout.gift_message": ["Gift message is required"] }),
    );

    expect(input).toHaveAccessibleDescription("Gift message is required");
  });

  it("does not blame an answer typed since on the one the cart holds", async () => {
    const user = userEvent.setup();
    const ref = createRef<OrderFieldsSectionHandle>();
    const section = (errors?: Record<string, string[]>) => (
      <OrderFieldsSection
        country="us"
        ref={ref}
        definitions={[giftMessage]}
        initialValues={{}}
        onSave={vi.fn().mockResolvedValue({ success: true })}
        errors={errors}
      />
    );
    const { rerender } = render(section());

    const input = screen.getByLabelText("Gift message");
    await user.type(input, "Love");
    await act(async () => {
      await ref.current?.flush();
    });
    await user.type(input, ", Ana");
    rerender(section({ "checkout.gift_message": ["Sign the message"] }));

    expect(screen.queryByText("Sign the message")).toBeNull();
  });

  it("saves a typed value when the shopper leaves the field", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn().mockResolvedValue({ success: true });
    render(
      <OrderFieldsSection
        country="us"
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
        country="us"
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
        country="us"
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
        country="us"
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
        country="us"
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
        country="us"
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

  describe("dates", () => {
    const deliveryDate: CustomFieldDefinition = {
      ...giftMessage,
      id: "cfdef_date",
      key: "delivery_date",
      full_key: "checkout.delivery_date",
      label: "Delivery date",
      field_type: "date",
      validations: {
        ...giftMessage.validations,
        min: "2026-12-10",
        max: "2027-01-31",
      },
    };
    const deliverAt: CustomFieldDefinition = {
      ...deliveryDate,
      id: "cfdef_at",
      key: "deliver_at",
      full_key: "checkout.deliver_at",
      label: "Deliver at",
      field_type: "date_time",
      validations: { ...giftMessage.validations, max: null },
    };

    async function renderDate(
      definition: CustomFieldDefinition,
      value: string,
      country = "us",
    ) {
      const onSave = vi.fn().mockResolvedValue({ success: true });
      const ref = createRef<OrderFieldsSectionHandle>();
      render(
        <OrderFieldsSection
          ref={ref}
          country={country}
          definitions={[definition]}
          initialValues={{ [definition.full_key]: value }}
          onSave={onSave}
        />,
      );
      const input = await screen.findByLabelText(definition.label);
      const flush = async (): Promise<boolean | undefined> => {
        let flushed: boolean | undefined;
        await act(async () => {
          flushed = await ref.current?.flush();
        });
        return flushed;
      };
      return { user: userEvent.setup(), onSave, input, flush, ref };
    }

    it("reads out what is wrong with a date along with its format", async () => {
      render(
        <OrderFieldsSection
          country="us"
          definitions={[deliveryDate, deliverAt]}
          initialValues={{}}
          onSave={vi.fn()}
          errors={{
            "checkout.delivery_date": ["Choose a later date"],
            "checkout.deliver_at": ["Choose a later time"],
          }}
        />,
      );

      expect(
        await screen.findByLabelText("Delivery date"),
      ).toHaveAccessibleDescription("Choose a later date MM/DD/YYYY");
      expect(screen.getByLabelText("Deliver at")).toHaveAccessibleDescription(
        "Choose a later time MM/DD/YYYY",
      );
      expect(
        screen.getByRole("group", { name: "timeFor:Deliver at" }),
      ).toHaveAccessibleDescription("Choose a later time");
    });

    it("saves the day picked in the calendar at once", async () => {
      const { user, onSave, input } = await renderDate(
        deliveryDate,
        "2026-12-24",
      );
      expect(input).toHaveValue("12/24/2026");

      await user.click(
        screen.getByRole("button", { name: "chooseDate:Delivery date" }),
      );
      await user.click(
        screen.getByRole("gridcell", { name: /December 18, 2026/ }),
      );

      expect(input).toHaveValue("12/18/2026");
      expect(onSave).toHaveBeenCalledWith([
        { key: "checkout.delivery_date", value: "2026-12-18" },
      ]);
    });

    it("reads a typed date in the way the shopper's country writes it", async () => {
      const { user, onSave, input, flush } = await renderDate(
        deliveryDate,
        "",
        "gb",
      );

      await user.type(input, "05/01/2027");
      await user.tab();

      expect(await flush()).toBe(true);
      expect(onSave).toHaveBeenCalledExactlyOnceWith([
        { key: "checkout.delivery_date", value: "2027-01-05" },
      ]);
    });

    it.each([
      ["text that is no date", "soon"],
      ["a date out of bounds", "12/01/2026"],
    ])("stops the payment on %s", async (_case, typed) => {
      const { user, onSave, input, flush } = await renderDate(
        deliveryDate,
        "2026-12-24",
      );

      await user.clear(input);
      await user.type(input, typed);
      await user.tab();

      // The cart still holds the 24th, which is not what the field shows.
      expect(await flush()).toBe(false);
      expect(onSave).not.toHaveBeenCalled();
      expect(screen.getByText("invalidDate")).toBeVisible();
      expect(input).toHaveAttribute("aria-invalid", "true");

      await user.clear(input);
      expect(screen.queryByText("invalidDate")).toBeNull();
      await user.type(input, "12/25/2026");
      await user.tab();
      expect(await flush()).toBe(true);
      expect(onSave).toHaveBeenLastCalledWith([
        { key: "checkout.delivery_date", value: "2026-12-25" },
      ]);
    });

    it("saves a date and a time the shopper never left", async () => {
      const date = await renderDate(deliveryDate, "2026-12-24");
      await date.user.clear(date.input);
      await date.user.type(date.input, "12/25/2026");
      expect(await date.flush()).toBe(true);
      expect(date.onSave).toHaveBeenLastCalledWith([
        { key: "checkout.delivery_date", value: "2026-12-25" },
      ]);

      const at = await renderDate(deliverAt, "");
      await at.user.type(at.input, "12/24/2026");
      // Left without its time, which the check has to see right away.
      expect(await at.flush()).toBe(false);
      expect(at.onSave).not.toHaveBeenCalled();
    });

    it("replaces text that is no date when the day it held is picked again", async () => {
      const { user, onSave, input, flush } = await renderDate(
        deliveryDate,
        "2026-12-24",
      );
      await user.clear(input);
      await user.type(input, "soon");
      await user.tab();
      expect(await flush()).toBe(false);

      await user.click(
        screen.getByRole("button", { name: "chooseDate:Delivery date" }),
      );
      await user.click(
        screen.getByRole("gridcell", { name: /December 24, 2026/ }),
      );

      expect(input).toHaveValue("12/24/2026");
      expect(screen.queryByText("invalidDate")).toBeNull();
      expect(await flush()).toBe(true);
      expect(onSave).not.toHaveBeenCalled();
    });

    it("reads a date changed while a save is running", async () => {
      const { user, onSave, input, ref } = await renderDate(
        deliveryDate,
        "2026-12-24",
      );
      const retype = async (text: string) => {
        await user.clear(input);
        await user.type(input, text);
      };
      // Pay Now with each save held open while the next text is typed.
      const flushWhileTyping = async (...texts: string[]) => {
        const finish: Array<() => void> = [];
        for (const _ of texts) {
          onSave.mockReturnValueOnce(
            new Promise((resolve) => {
              finish.push(() => resolve({ success: true }));
            }),
          );
        }
        let flushed: boolean | undefined;
        await act(async () => {
          void ref.current?.flush().then((result) => {
            flushed = result;
          });
        });
        for (const [index, text] of texts.entries()) {
          await retype(text);
          await act(async () => finish[index]());
        }
        await waitFor(() => expect(flushed).toBeDefined());
        return flushed;
      };

      await retype("12/25/2026");
      expect(await flushWhileTyping("soon")).toBe(false);
      expect(screen.getByText("invalidDate")).toBeInTheDocument();

      await retype("12/26/2026");
      expect(await flushWhileTyping("12/28/2026")).toBe(true);
      expect(onSave).toHaveBeenLastCalledWith([
        { key: "checkout.delivery_date", value: "2026-12-28" },
      ]);

      // The date typed during the first save is written by a second one.
      await retype("12/29/2026");
      expect(await flushWhileTyping("12/30/2026", "later")).toBe(false);
    });

    it("leaves an unreadable number out of the date check", async () => {
      const { input, flush } = await renderDate(
        { ...giftMessage, field_type: "number", label: "Gift message" },
        "5",
      );
      // jsdom reports no bad input for a number.
      Object.defineProperty(input, "validity", { value: { badInput: true } });

      expect(await flush()).toBe(true);
      expect(screen.queryByText("invalidDate")).toBeNull();
    });

    it("clears a date", async () => {
      const { user, onSave, input, flush } = await renderDate(
        deliveryDate,
        "2026-12-24",
      );

      await user.clear(input);
      await user.tab();

      expect(await flush()).toBe(true);
      expect(onSave).toHaveBeenCalledExactlyOnceWith([
        { key: "checkout.delivery_date", value: "" },
      ]);
    });

    it("shows a stored date-time in the shopper's time zone and saves the instant", async () => {
      const { user, onSave, input, flush } = await renderDate(
        deliverAt,
        new Date("2026-12-24T18:30").toISOString(),
      );
      expect(input).toHaveValue("12/24/2026");
      const [hour, minute, dayPeriod] = screen.getAllByRole("spinbutton");
      expect(hour).toHaveValue("06");
      expect(minute).toHaveValue("30");
      expect(dayPeriod).toHaveValue("PM");

      await user.click(minute);
      await user.keyboard("31");

      expect(await flush()).toBe(true);
      expect(onSave).toHaveBeenLastCalledWith([
        {
          key: "checkout.deliver_at",
          value: new Date("2026-12-24T18:31").toISOString(),
        },
      ]);
    });

    it("shows the time that is saved when the clocks skip the one typed", async () => {
      vi.stubEnv("TZ", "America/New_York");
      try {
        const { user, onSave, input, flush } = await renderDate(deliverAt, "");
        await user.type(input, "03/08/2026");
        await user.tab();
        const segments = screen.getAllByRole("spinbutton");
        await user.click(segments[0]);
        await user.keyboard("0230a");

        expect(await flush()).toBe(true);
        expect(onSave).toHaveBeenLastCalledWith([
          { key: "checkout.deliver_at", value: "2026-03-08T07:30:00.000Z" },
        ]);
        expect(segments[0]).toHaveValue("03");
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("stops the payment on a date without its time", async () => {
      const { user, onSave, input, flush } = await renderDate(
        deliverAt,
        "",
        "gb",
      );

      await user.type(input, "24/12/2026");
      await user.tab();
      expect(await flush()).toBe(false);
      expect(screen.getByText("invalidDateTime")).toBeVisible();
      expect(onSave).not.toHaveBeenCalled();

      const [hour] = screen.getAllByRole("spinbutton");
      await user.click(hour);
      await user.keyboard("18");
      // Half a time is no time either.
      expect(await flush()).toBe(false);
      await user.click(screen.getAllByRole("spinbutton")[1]);
      await user.keyboard("30");
      expect(await flush()).toBe(true);
      expect(onSave).toHaveBeenLastCalledWith([
        {
          key: "checkout.deliver_at",
          value: new Date("2026-12-24T18:30").toISOString(),
        },
      ]);
    });
  });
});
