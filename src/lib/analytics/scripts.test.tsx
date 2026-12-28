import { act, render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearConsent, setUpConsent } from "./__tests__/shopper";
import { type Consent, saveConsent } from "./consent";
import {
  AnalyticsScripts,
  configuredProviders,
  consentCategories,
} from "./scripts";

vi.mock("@next/third-parties/google", () => ({
  GoogleTagManager: ({ gtmId }: { gtmId: string }) => (
    <i data-testid="gtm" data-id={gtmId} />
  ),
}));

// The real one appends its script to the document outside React.
vi.mock("next/script", () => ({
  default: ({ id, src }: { id: string; src?: string }) => (
    <i data-testid={id} data-src={src} />
  ),
}));

const EVERYTHING = { analytics: true, marketing: true };

describe("AnalyticsScripts", () => {
  beforeEach(() => {
    vi.stubEnv("GTM_ID", "GTM-ABC123");
    vi.stubEnv("KLAVIYO_COMPANY_ID", " AbC123 ");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    clearConsent();
  });

  function loadedWith(consent: Consent) {
    setUpConsent("gtm klaviyo", consent);
    const { container } = render(<AnalyticsScripts />);
    return [...container.children].map((script) =>
      script.getAttribute("data-testid"),
    );
  }

  it("asks for nothing and loads nothing when no provider is configured", () => {
    vi.stubEnv("GTM_ID", "");
    vi.stubEnv("KLAVIYO_COMPANY_ID", " ");

    expect(consentCategories()).toEqual([]);
    expect(configuredProviders()).toBeUndefined();
    expect(loadedWith(EVERYTHING)).toEqual([]);
  });

  it("offers only the categories a configured provider needs", () => {
    expect(consentCategories()).toEqual(["analytics", "marketing"]);
    expect(configuredProviders()).toBe("gtm klaviyo");

    vi.stubEnv("GTM_ID", "");
    expect(consentCategories()).toEqual(["marketing"]);
  });

  it("asks about marketing for GTM alone, whose ad settings follow it", () => {
    vi.stubEnv("KLAVIYO_COMPANY_ID", "");

    expect(consentCategories()).toEqual(["analytics", "marketing"]);
  });

  it("leaves nothing in the server's HTML, whatever the choice", () => {
    setUpConsent("gtm klaviyo", EVERYTHING);

    expect(renderToString(<AnalyticsScripts />)).toBe("");
  });

  it("loads the scripts of the allowed categories", () => {
    expect(loadedWith({ analytics: true, marketing: false })).toEqual(["gtm"]);
    expect(loadedWith({ analytics: false, marketing: true })).toEqual([
      "klaviyo-onsite",
    ]);
    expect(loadedWith({ analytics: false, marketing: false })).toEqual([]);
  });

  it("waits for the choice, then loads each script with its account", () => {
    document.documentElement.dataset.analytics = "gtm klaviyo";
    const { container, getByTestId } = render(<AnalyticsScripts />);
    expect(container).toBeEmptyDOMElement();

    act(() => saveConsent(EVERYTHING));

    expect(getByTestId("gtm")).toHaveAttribute("data-id", "GTM-ABC123");
    expect(getByTestId("klaviyo-onsite")).toHaveAttribute(
      "data-src",
      "https://static.klaviyo.com/onsite/js/AbC123/klaviyo.js?company_id=AbC123",
    );
  });
});
