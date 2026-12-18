import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DesktopMegaMenu } from "@/components/layout/DesktopMegaMenu";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, string>) =>
    values?.category ? `${key} ${values.category}` : key,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/us/en",
}));

const categories = [
  {
    id: "cat_1",
    name: "Women",
    permalink: "women",
    image_url: null,
    children: [
      {
        id: "cat_2",
        name: "Dresses",
        permalink: "women/dresses",
        image_url: null,
        children: [],
      },
    ],
  },
  {
    id: "cat_3",
    name: "Sale",
    permalink: "sale",
    image_url: null,
    children: [],
  },
];

describe("DesktopMegaMenu", () => {
  it("lists the categories and the other sections in the main navigation", () => {
    render(
      <DesktopMegaMenu
        categories={categories}
        links={[
          {
            key: "collections",
            href: "/us/en/collections",
            label: "Collections",
          },
        ]}
        basePath="/us/en"
      />,
    );

    const nav = screen.getByRole("navigation", { name: "mainNavigation" });
    expect(within(nav).getByRole("link", { name: "Women" })).toHaveAttribute(
      "href",
      "/us/en/c/women",
    );
    expect(within(nav).getByRole("link", { name: "Sale" })).toHaveClass(
      "text-destructive",
    );
    expect(
      within(nav).getByRole("link", { name: "Collections" }),
    ).toHaveAttribute("href", "/us/en/collections");
  });

  it("opens a panel of subcategories on focus and closes it on Escape", () => {
    render(
      <DesktopMegaMenu categories={categories} links={[]} basePath="/us/en" />,
    );

    const trigger = screen.getByRole("link", { name: "Women" });
    fireEvent.focus(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const panel = screen.getByRole("region", { name: "Women" });
    expect(
      within(panel).getByRole("link", { name: "allInCategory Women" }),
    ).toHaveAttribute("href", "/us/en/c/women");
    expect(
      within(panel).getByRole("link", { name: "Dresses" }),
    ).toHaveAttribute("href", "/us/en/c/women/dresses");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Women" })).toBeNull();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
});
