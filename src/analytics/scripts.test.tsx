import { GoogleTagManager } from "@next/third-parties/google";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GtmScript } from "./gtm/GtmScript";
import { KlaviyoScript } from "./klaviyo/KlaviyoScript";
import { AnalyticsScripts } from "./scripts";

afterEach(() => {
  vi.unstubAllEnvs();
});

it("renders every provider's script", () => {
  const { children } = AnalyticsScripts().props;

  expect(children.map((script: ReactElement) => script.type)).toEqual([
    GtmScript,
    KlaviyoScript,
  ]);
});

describe("GtmScript", () => {
  it("loads the container when GTM_ID is set", () => {
    vi.stubEnv("GTM_ID", "GTM-ABC123");

    const script = GtmScript();

    expect(script?.type).toBe(GoogleTagManager);
    expect(script?.props).toEqual({ gtmId: "GTM-ABC123" });
  });

  it("loads nothing when GTM_ID is empty", () => {
    vi.stubEnv("GTM_ID", "");

    expect(GtmScript()).toBeNull();
  });
});

describe("KlaviyoScript", () => {
  it("loads Klaviyo's script when KLAVIYO_COMPANY_ID is set", () => {
    vi.stubEnv("KLAVIYO_COMPANY_ID", "AbC123");

    const fragment = KlaviyoScript() as ReactElement<{
      children: ReactElement<{ id: string; src?: string }>[];
    }>;
    const loaded = fragment.props.children;

    expect(loaded.map((script) => script.props.id)).toEqual([
      "klaviyo-init",
      "klaviyo-onsite",
    ]);
    expect(loaded[1].props.src).toBe(
      "https://static.klaviyo.com/onsite/js/AbC123/klaviyo.js?company_id=AbC123",
    );
  });

  it("loads nothing when KLAVIYO_COMPANY_ID is empty", () => {
    vi.stubEnv("KLAVIYO_COMPANY_ID", "");

    expect(KlaviyoScript()).toBeNull();
  });
});
