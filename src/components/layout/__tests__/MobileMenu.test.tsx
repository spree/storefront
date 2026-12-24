import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MobileMenu } from "@/components/layout/MobileMenu";
// Loaded on demand by the component; imported here so no test waits for it.
import "@/components/layout/MobileMenuDrawer";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) =>
    ({
      closeMenu: "Close menu",
      openMenu: "Open menu",
      menu: "Menu",
      home: "Home",
      allProducts: "All Products",
      contact: "Contact",
      myAccount: "My Account",
      wholesale: "Wholesale",
      sellers: "Sellers",
      collections: "Collections",
      categories: "Categories",
      back: "Back",
    })[key] ?? key,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/us/en",
}));

vi.mock("@/components/layout/RegionPreferences", () => ({
  RegionPreferences: ({ variant }: { variant: string }) => (
    <button type="button" aria-label="Region and language">
      {variant}
    </button>
  ),
}));

describe("MobileMenu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("places My Account below Wholesale and Region and language at the foot", async () => {
    const user = userEvent.setup();

    render(
      <MobileMenu rootCategories={[]} basePath="/us/en" wholesaleEnabled />,
    );
    await user.click(screen.getByRole("button", { name: "Open menu" }));

    const menu = await screen.findByRole("dialog", { name: "Menu" });
    const wholesale = within(menu).getByRole("link", { name: "Wholesale" });
    const myAccount = within(menu).getByRole("link", { name: "My Account" });
    const regionPreferences = within(menu).getByRole("button", {
      name: "Region and language",
    });

    expect(
      wholesale.compareDocumentPosition(myAccount) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      myAccount.compareDocumentPosition(regionPreferences) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("keeps the wholesale entry hidden when the addon is disabled", async () => {
    const user = userEvent.setup();

    render(
      <MobileMenu
        rootCategories={[]}
        basePath="/us/en"
        wholesaleEnabled={false}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Open menu" }));

    const menu = await screen.findByRole("dialog", { name: "Menu" });
    expect(
      within(menu).queryByRole("link", { name: "Wholesale" }),
    ).not.toBeInTheDocument();
    expect(
      within(menu).getByRole("link", { name: "My Account" }),
    ).toHaveAttribute("href", "/us/en/account");
  });

  it("links to the seller directory only when the marketplace is enabled", async () => {
    const user = userEvent.setup();

    const { unmount } = render(
      <MobileMenu
        rootCategories={[]}
        basePath="/us/en"
        wholesaleEnabled={false}
        marketplaceEnabled
      />,
    );
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    expect(
      within(await screen.findByRole("dialog", { name: "Menu" })).getByRole(
        "link",
        {
          name: "Sellers",
        },
      ),
    ).toHaveAttribute("href", "/us/en/sellers");
    unmount();

    render(
      <MobileMenu
        rootCategories={[]}
        basePath="/us/en"
        wholesaleEnabled={false}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    expect(
      within(await screen.findByRole("dialog", { name: "Menu" })).queryByRole(
        "link",
        {
          name: "Sellers",
        },
      ),
    ).not.toBeInTheDocument();
  });

  it("lists collections in their own panel, like a category's children", async () => {
    const user = userEvent.setup();

    render(
      <MobileMenu
        rootCategories={[]}
        collections={[
          { id: "coll_1", name: "On Sale", permalink: "on-sale" },
          { id: "coll_2", name: "New Arrivals", permalink: "new-arrivals" },
        ]}
        basePath="/us/en"
        wholesaleEnabled={false}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const menu = await screen.findByRole("dialog", { name: "Menu" });
    await user.click(within(menu).getByRole("button", { name: "Collections" }));

    expect(within(menu).getByRole("link", { name: "On Sale" })).toHaveAttribute(
      "href",
      "/us/en/collections/on-sale",
    );
    expect(
      within(menu).getByRole("link", { name: "New Arrivals" }),
    ).toHaveAttribute("href", "/us/en/collections/new-arrivals");
    expect(
      within(menu).getByRole("link", { name: "allInCategory" }),
    ).toHaveAttribute("href", "/us/en/collections");
  });

  it("falls back to a plain Collections link when none were loaded", async () => {
    const user = userEvent.setup();

    render(
      <MobileMenu
        rootCategories={[]}
        basePath="/us/en"
        wholesaleEnabled={false}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Open menu" }));

    expect(
      within(await screen.findByRole("dialog", { name: "Menu" })).getByRole(
        "link",
        {
          name: "Collections",
        },
      ),
    ).toHaveAttribute("href", "/us/en/collections");
  });
});

describe("MobileMenu category panels", () => {
  it("opens a category's panel with a link to all of it and its children", async () => {
    const user = userEvent.setup();

    render(
      <MobileMenu
        rootCategories={[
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
        ]}
        basePath="/us/en"
        wholesaleEnabled={false}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const menu = await screen.findByRole("dialog", { name: "Menu" });
    await user.click(within(menu).getByRole("button", { name: "Women" }));

    const panel = within(menu).getByRole("navigation", { name: "Women" });
    expect(
      within(panel).getByRole("link", { name: "allInCategory" }),
    ).toHaveAttribute("href", "/us/en/c/women");
    expect(
      within(panel).getByRole("link", { name: "Dresses" }),
    ).toHaveAttribute("href", "/us/en/c/women/dresses");
    expect(within(menu).getByRole("button", { name: "Back" })).toBeVisible();
  });
});
