import { act, render, waitFor } from "@testing-library/react";
import { settle } from "@ui-sdk/core/testing";
import { createAgent } from "@ui-sdk/react/agent";
import { describe, expect, it, vi } from "vitest";
import { MobileMenu } from "@/components/layout/MobileMenu";
import { RegionPreferences } from "@/components/layout/RegionPreferences";
import { SortMenu } from "@/components/products/filters/SortMenu";
// Loaded on demand by the components; imported here so no test waits for them.
import "@/components/layout/MobileMenuDrawer";
import "@/components/layout/RegionPreferencesPopover";
import "@/components/products/filters/SortMenuList";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/contexts/StoreContext", () => ({
  useStore: () => ({
    countries: [],
    country: "us",
    currency: "USD",
    locale: "en",
  }),
}));

vi.mock("@/hooks/useCountrySwitch", () => ({
  useCountrySwitch: () => ({ handleCountrySelect: vi.fn() }),
}));

// One bridge per file: it tracks every ui-sdk component that mounts.
const agent = createAgent();

describe("agent bridge on overlays that load on demand", () => {
  it.each([
    [
      "sort",
      "menu",
      <SortMenu
        key="sort"
        sortOptions={[{ id: "a", label: "First" }]}
        activeSortBy="a"
        onSortChange={vi.fn()}
      />,
    ],
    ["title", "dialog", <RegionPreferences key="region" variant="header" />],
    [
      "openMenu",
      "dialog",
      <MobileMenu
        key="menu"
        rootCategories={[]}
        basePath="/us/en"
        wholesaleEnabled={false}
      />,
    ],
  ])(
    "lists %s before it was ever opened, and opens its %s",
    async (label, role, element) => {
      render(element);
      await act(async () => {
        await settle();
      });

      const entry = agent.snapshot().find((item) => item.label === label);
      expect(entry?.actions).toContain("press");

      await act(async () => {
        await agent.act({
          steps: [{ ref: entry?.ref ?? "", action: "press" }],
        });
      });
      await waitFor(() =>
        expect(document.querySelector(`[role="${role}"]`)).toBeInTheDocument(),
      );
    },
  );
});
