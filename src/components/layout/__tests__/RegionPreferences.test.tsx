import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RegionPreferences } from "@/components/layout/RegionPreferences";
// Loaded on demand by the component; imported here so no test waits for it.
import "@/components/layout/RegionPreferencesPopover";
import type { CountryWithMarket } from "@/contexts/StoreContext";
import { useStore } from "@/contexts/StoreContext";
import { useCountrySwitch } from "@/hooks/useCountrySwitch";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) =>
    ({
      title: "Region and language",
      description:
        "Choose your region and language. Currency is set by the selected region.",
      region: "Region",
      language: "Language",
      updatePreferences: "Update preferences",
      updatingPreferences: "Updating preferences...",
      updatePreferencesFailed: "Could not update preferences.",
    })[key] ?? key,
}));

vi.mock("@/contexts/StoreContext", () => ({
  useStore: vi.fn(),
}));

vi.mock("@/hooks/useCountrySwitch", () => ({
  useCountrySwitch: vi.fn(),
}));

const mockUseStore = vi.mocked(useStore);
const mockUseCountrySwitch = vi.mocked(useCountrySwitch);

const countries = [
  {
    iso: "US",
    name: "United States",
    currency: "USD",
    default_locale: "en",
    supported_locales: ["en"],
    marketId: "market-us",
  },
  {
    iso: "CA",
    name: "Canada",
    currency: "USD",
    default_locale: "fr",
    supported_locales: ["en", "fr"],
    marketId: "market-ca",
  },
] as CountryWithMarket[];

describe("RegionPreferences", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseStore.mockReturnValue({
      countries,
      country: "us",
      currency: "USD",
      locale: "en",
      loading: false,
      companyRegistration: false,
      supportEmail: null,
      storeName: "Spree Store",
    });
  });

  it("opens the dialog and submits the selected region and language", async () => {
    const user = userEvent.setup();
    const handleCountrySelect = vi.fn().mockResolvedValue(true);
    mockUseCountrySwitch.mockReturnValue({
      handleCountrySelect,
      isCartLoading: false,
      isCountryNavigating: false,
    });

    render(<RegionPreferences variant="header" />);

    // The announcement bar names the current country.
    expect(
      screen.getByRole("button", { name: "Region and language" }),
    ).toHaveTextContent("United States");

    await user.click(
      screen.getByRole("button", { name: "Region and language" }),
    );

    expect(
      await screen.findByRole("dialog", { name: "Region and language" }),
    ).toBeInTheDocument();

    const region = screen.getByRole("combobox", { name: "Region" });
    expect(region).toHaveTextContent("United States (USD)");
    await user.click(region);
    await user.click(screen.getByRole("option", { name: "Canada (USD)" }));
    expect(region).toHaveTextContent("Canada (USD)");
    // A new country switches to its market's default language.
    expect(screen.getByLabelText("Language")).toHaveValue("fr");

    await user.click(
      await screen.findByRole("button", { name: "Update preferences" }),
    );

    expect(handleCountrySelect).toHaveBeenCalledWith(countries[1], "fr");
  });

  it("closes when its button is pressed again, and gives focus back on Escape", async () => {
    const user = userEvent.setup();
    mockUseCountrySwitch.mockReturnValue({
      handleCountrySelect: vi.fn(),
      isCartLoading: false,
      isCountryNavigating: false,
    });

    render(<RegionPreferences variant="header" />);
    const button = screen.getByRole("button", { name: "Region and language" });
    await user.click(button);
    const region = await screen.findByRole("combobox", { name: "Region" });
    await waitFor(() => expect(region).toHaveFocus());
    expect(button).toHaveAttribute("aria-expanded", "true");

    await user.click(button);
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(button).toHaveAttribute("aria-expanded", "false");

    await user.click(button);
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(button).toHaveFocus());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes on Escape while its button has focus", async () => {
    const user = userEvent.setup();
    mockUseCountrySwitch.mockReturnValue({
      handleCountrySelect: vi.fn(),
      isCartLoading: false,
      isCountryNavigating: false,
    });

    render(<RegionPreferences variant="header" />);
    const button = screen.getByRole("button", { name: "Region and language" });
    await user.click(button);
    const region = await screen.findByRole("combobox", { name: "Region" });
    await waitFor(() => expect(region).toHaveFocus());

    await user.tab({ shift: true });
    expect(button).toHaveFocus();
    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps a language the shopper picks after choosing a country", async () => {
    const user = userEvent.setup();
    const handleCountrySelect = vi.fn().mockResolvedValue(true);
    mockUseCountrySwitch.mockReturnValue({
      handleCountrySelect,
      isCartLoading: false,
      isCountryNavigating: false,
    });

    render(<RegionPreferences variant="header" />);
    await user.click(
      screen.getByRole("button", { name: "Region and language" }),
    );
    await user.click(await screen.findByRole("combobox", { name: "Region" }));
    await user.click(screen.getByRole("option", { name: "Canada (USD)" }));
    await user.selectOptions(screen.getByLabelText("Language"), "en");
    await user.click(
      await screen.findByRole("button", { name: "Update preferences" }),
    );

    expect(handleCountrySelect).toHaveBeenCalledWith(countries[1], "en");
  });

  it("disables submission while the cart is loading", async () => {
    const user = userEvent.setup();
    mockUseCountrySwitch.mockReturnValue({
      handleCountrySelect: vi.fn(),
      isCartLoading: true,
      isCountryNavigating: false,
    });

    render(<RegionPreferences variant="menu" />);
    await user.click(
      screen.getByRole("button", { name: "Region and language" }),
    );

    expect(
      await screen.findByRole("button", { name: "Update preferences" }),
    ).toBeDisabled();
  });

  it("shows an error when the region switch fails", async () => {
    const user = userEvent.setup();
    mockUseCountrySwitch.mockReturnValue({
      handleCountrySelect: vi.fn().mockResolvedValue(false),
      isCartLoading: false,
      isCountryNavigating: false,
    });

    render(<RegionPreferences variant="header" />);
    await user.click(
      screen.getByRole("button", { name: "Region and language" }),
    );
    await user.click(
      await screen.findByRole("button", { name: "Update preferences" }),
    );

    expect(
      screen.getByText("Could not update preferences."),
    ).toBeInTheDocument();
  });
});
