import { render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CardBrandIcon } from "@/components/ui/card-brand-icon";
import { CardBrandDrawing } from "@/components/ui/card-brand-icons";
import { getCardIconType } from "@/lib/utils/credit-card";

describe("CardBrandIcon", () => {
  it.each(["visa", "mastercard", "american_express", "some_new_brand"])(
    "draws %s in a box that keeps its size while the drawing loads",
    async (brand) => {
      const { container } = render(<CardBrandIcon brand={brand} />);
      expect(container.firstElementChild).toHaveClass("aspect-[780/500]");

      await waitFor(() =>
        expect(container.querySelector("svg")).toBeInTheDocument(),
      );
      const { container: expected } = render(
        <CardBrandDrawing type={getCardIconType(brand)} />,
      );
      expect(container.querySelector("svg")?.outerHTML).toBe(
        expected.querySelector("svg")?.outerHTML,
      );
    },
  );

  it("tells brands apart", () => {
    const { container: visa } = render(<CardBrandDrawing type="Visa" />);
    const { container: amex } = render(
      <CardBrandDrawing type={getCardIconType("american_express")} />,
    );
    expect(visa.innerHTML).not.toBe(amex.innerHTML);
  });
});
