import type { LineItem } from "@spree/sdk";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  CartLineItemOptions,
  getCartDisplayOptions,
} from "@/components/cart/CartLineItemOptions";

type OptionValue = LineItem["option_values"][number];

function optionValue(overrides: Partial<OptionValue>): OptionValue {
  return {
    id: "optval_1",
    option_type_id: "opt_1",
    name: "m",
    label: "M",
    position: 1,
    color_code: null,
    option_type_name: "size",
    option_type_label: "Size",
    image_url: null,
    ...overrides,
  };
}

describe("getCartDisplayOptions", () => {
  it("orders option values by position and marks colors", () => {
    const options = getCartDisplayOptions({
      options_text: "",
      option_values: [
        optionValue({ id: "b", label: "M", position: 2 }),
        optionValue({
          id: "a",
          label: "Red",
          position: 1,
          color_code: "#ff0000",
          option_type_name: "color",
        }),
      ],
    });

    expect(options).toEqual([
      { id: "a", label: "Red", isColor: true, colorCode: "#ff0000" },
      { id: "b", label: "M", isColor: false, colorCode: null },
    ]);
  });

  it("falls back to the options text when the line has no values", () => {
    const options = getCartDisplayOptions({
      options_text: "Size: M, Colour: Blue",
      option_values: [],
    });

    expect(options.map((option) => option.label)).toEqual(["M", "Blue"]);
    expect(options[1].isColor).toBe(true);
  });
});

describe("CartLineItemOptions", () => {
  it("renders nothing without options", () => {
    const { container } = render(
      <CartLineItemOptions
        item={{ options_text: "", option_values: [] }}
        className=""
        optionClassName=""
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("separates options with a hidden divider", () => {
    render(
      <CartLineItemOptions
        item={{ options_text: "Size: M, Color: Red", option_values: [] }}
        className=""
        optionClassName=""
      />,
    );
    expect(screen.getByText("M")).toBeInTheDocument();
    expect(screen.getByText("Red")).toBeInTheDocument();
    expect(screen.getByText("|")).toHaveAttribute("aria-hidden", "true");
  });
});
