import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConsentPrompt } from "../ConsentPrompt";
import { CookieConsent } from "../CookieConsent";
import { CookieSettings } from "../CookieSettings";
import { CookieSettingsButton } from "../CookieSettingsButton";
import { loadConsentBanner } from "../load-banner";
import { closeCookieSettings } from "../settings";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("../load-banner", async (importOriginal) => {
  const original = await importOriginal<typeof import("../load-banner")>();
  return { loadConsentBanner: vi.fn(original.loadConsentBanner) };
});
vi.mock("@/lib/data/policy-links", () => ({
  getPolicyLinks: vi.fn(async () => []),
}));

// The cookie's name and format are what stores and server code rely on, so
// these tests write it out instead of borrowing the module's constants.
function storeConsent(value: string, attributes = "") {
  // biome-ignore lint/suspicious/noDocumentCookie: jsdom has no Cookie Store API
  document.cookie = `_spree_consent=${value}; path=/${attributes}`;
}

function renderPage() {
  render(
    <>
      <ConsentPrompt
        categories={["analytics", "marketing"]}
        privacyLink={null}
      />
      <CookieSettingsButton />
    </>,
  );
}

const banner = () => screen.findByRole("region", { name: "title" });
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

describe("the consent banner", () => {
  afterEach(() => {
    act(closeCookieSettings);
    storeConsent("", "; Max-Age=0");
    vi.unstubAllEnvs();
  });

  it("asks without taking focus, with nothing ticked and every choice alike", async () => {
    renderPage();
    const region = within(await banner());

    expect(document.body).toHaveFocus();
    for (const box of region.getAllByRole("checkbox")) {
      expect(box).not.toBeChecked();
      expect(box).toHaveAttribute("data-agent-confirm");
    }
    const buttons = region.getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual([
      "rejectAll",
      "save",
      "acceptAll",
    ]);
    expect(new Set(buttons.map((button) => button.className)).size).toBe(1);
    for (const button of buttons) {
      expect(button).toHaveAttribute("data-agent-confirm", button.textContent);
    }
  });

  it.each([
    ["rejectAll", "v=1&analytics=no&marketing=no"],
    ["acceptAll", "v=1&analytics=yes&marketing=yes"],
    ["save", "v=1&analytics=yes&marketing=no"],
  ])("stores the choice of %s and goes away", async (button, stored) => {
    renderPage();
    await banner();
    fireEvent.click(screen.getByRole("checkbox", { name: "analytics" }));
    press(button);

    expect(document.cookie).toBe(`_spree_consent=${stored}`);
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("reopens from the footer with the stored choice, and gives focus back", async () => {
    storeConsent("v=1&analytics=yes&marketing=no");
    renderPage();
    expect(screen.queryByRole("region")).toBeNull();

    press("settings");
    const region = await banner();
    expect(region).toHaveFocus();
    expect(screen.getByRole("checkbox", { name: "analytics" })).toBeChecked();

    fireEvent.keyDown(region, { key: "Escape" });
    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.getByRole("button", { name: "settings" })).toHaveFocus();
    expect(document.cookie).toContain("analytics=yes");
  });

  it("asks again about a category the shopper was never asked about", async () => {
    storeConsent("v=1&analytics=yes");
    renderPage();

    await banner();
    expect(screen.getByRole("checkbox", { name: "analytics" })).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "marketing" }),
    ).not.toBeChecked();
    // No way to put it off: it would be gone without an answer.
    expect(screen.queryByRole("button", { name: "close" })).toBeNull();
  });

  it("opens from the footer after its code failed to load on arrival", async () => {
    vi.mocked(loadConsentBanner).mockRejectedValueOnce(new Error("offline"));
    renderPage();
    await act(async () => {});
    expect(screen.queryByRole("region")).toBeNull();

    press("settings");
    await banner();
    press("rejectAll");

    expect(document.cookie).toContain("analytics=no");
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("renders neither banner nor footer control without a provider", () => {
    vi.stubEnv("GTM_ID", "");
    vi.stubEnv("KLAVIYO_COMPANY_ID", "");
    const { container } = render(
      <>
        <CookieConsent country={"us" as never} locale={"en" as never} />
        <CookieSettings />
      </>,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
