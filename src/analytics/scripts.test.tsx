import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalyticsScripts } from "./scripts";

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

describe("AnalyticsScripts", () => {
  beforeEach(() => {
    vi.stubEnv("GTM_ID", "");
    vi.stubEnv("KLAVIYO_COMPANY_ID", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("loads nothing when no provider is configured", () => {
    const { container } = render(<AnalyticsScripts />);

    expect(container).toBeEmptyDOMElement();
  });

  it("loads only the GTM container when GTM_ID is set", () => {
    vi.stubEnv("GTM_ID", "GTM-ABC123");

    const { container, getByTestId } = render(<AnalyticsScripts />);

    expect(getByTestId("gtm")).toHaveAttribute("data-id", "GTM-ABC123");
    expect(container.children).toHaveLength(1);
  });

  it("loads only Klaviyo's loader, then its script, when KLAVIYO_COMPANY_ID is set", () => {
    vi.stubEnv("KLAVIYO_COMPANY_ID", "AbC123");

    const { container, getByTestId } = render(<AnalyticsScripts />);

    expect(
      [...container.children].map((script) =>
        script.getAttribute("data-testid"),
      ),
    ).toEqual(["klaviyo-init", "klaviyo-onsite"]);
    expect(getByTestId("klaviyo-onsite")).toHaveAttribute(
      "data-src",
      "https://static.klaviyo.com/onsite/js/AbC123/klaviyo.js?company_id=AbC123",
    );
  });
});
