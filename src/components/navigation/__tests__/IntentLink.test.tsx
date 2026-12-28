import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({
    prefetch,
    ...props
  }: ComponentProps<"a"> & { prefetch: boolean | "auto" }) => (
    <a data-prefetch={String(prefetch)} {...props} />
  ),
}));

import { IntentLink } from "@/components/navigation/IntentLink";

describe("IntentLink", () => {
  it("prefetches only the route's shell until the shopper shows intent", () => {
    render(<IntentLink href="/us/en/products/tote">Tote</IntentLink>);

    expect(screen.getByRole("link")).toHaveAttribute("data-prefetch", "auto");
  });

  it.each([
    ["hover", fireEvent.mouseEnter, "onMouseEnter"],
    ["focus", fireEvent.focus, "onFocus"],
    ["touch", fireEvent.touchStart, "onTouchStart"],
  ] as const)(
    "prefetches the page on %s and keeps the caller's handler",
    (_, fire, prop) => {
      const handler = vi.fn();
      render(
        <IntentLink href="/us/en/products/tote" {...{ [prop]: handler }}>
          Tote
        </IntentLink>,
      );

      fire(screen.getByRole("link"));

      expect(screen.getByRole("link")).toHaveAttribute("data-prefetch", "true");
      expect(handler).toHaveBeenCalledOnce();
    },
  );

  it("waits for intent again when it points at another page", () => {
    const { rerender } = render(<IntentLink href="/tote">Tote</IntentLink>);
    fireEvent.mouseEnter(screen.getByRole("link"));
    expect(screen.getByRole("link")).toHaveAttribute("data-prefetch", "true");

    rerender(<IntentLink href="/tote?variant=red">Tote</IntentLink>);
    expect(screen.getByRole("link")).toHaveAttribute("data-prefetch", "auto");

    fireEvent.mouseEnter(screen.getByRole("link"));
    expect(screen.getByRole("link")).toHaveAttribute("data-prefetch", "true");
  });
});
