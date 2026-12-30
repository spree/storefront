import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DocumentShell, vercelAnalyticsEnabled } from "./DocumentShell";

vi.mock("next/font/google", () => ({
  Inter_Tight: () => ({ variable: "--font-inter-tight" }),
}));

vi.mock("@/lib/analytics/scripts", () => ({
  AnalyticsScripts: () => <i id="analytics-scripts" />,
}));

vi.mock("@vercel/analytics/next", () => ({
  Analytics: () => null,
}));

vi.mock("@vercel/speed-insights/next", () => ({
  SpeedInsights: () => null,
}));

describe("DocumentShell", () => {
  function renderedTypes(node: ReactNode): unknown[] {
    if (Array.isArray(node)) return node.flatMap(renderedTypes);
    if (!node || typeof node !== "object" || !("props" in node)) return [];
    const element = node as ReactElement<{ children?: ReactNode }>;
    return [element.type, ...renderedTypes(element.props.children)];
  }

  function shellTypes() {
    return renderedTypes(
      DocumentShell({ children: <main>Storefront</main>, locale: "en" }),
    );
  }

  it("renders the route locale and tolerates extension root mutations", () => {
    const document = DocumentShell({
      children: <main>Storefront</main>,
      locale: "de",
    });

    expect(document.type).toBe("html");
    expect(document.props.lang).toBe("de");
    expect(document.props.dir).toBe("ltr");
    expect(document.props.suppressHydrationWarning).toBe(true);
  });

  it("names the platform without a version", () => {
    const html = renderToStaticMarkup(
      DocumentShell({ children: null, locale: "en" }),
    );

    expect(html).toContain('<meta name="generator" content="Spree Commerce"/>');
  });

  it("links to /llms.txt from the head for agents", () => {
    const html = renderToStaticMarkup(
      DocumentShell({ children: null, locale: "en" }),
    );

    expect(html.split("</head>")[0]).toContain(
      '<link rel="describedby" href="/llms.txt" type="text/plain"/>',
    );
  });

  it("sets the document direction for RTL language tags", () => {
    const document = DocumentShell({
      children: <main>Storefront</main>,
      locale: "ar",
    });

    expect(document.props.dir).toBe("rtl");
  });

  it("loads the analytics providers' scripts in every document", () => {
    const html = renderToStaticMarkup(
      DocumentShell({ children: null, locale: "en" }),
    );

    expect(html).toContain('<i id="analytics-scripts"></i>');
  });

  describe("Vercel Analytics", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it("renders Analytics and Speed Insights on Vercel", () => {
      vi.stubEnv("VERCEL", "1");
      vi.stubEnv("VERCEL_ANALYTICS", "");

      expect(vercelAnalyticsEnabled()).toBe(true);
      expect(shellTypes()).toEqual(
        expect.arrayContaining([Analytics, SpeedInsights]),
      );
    });

    it("leaves them out on other hosts", () => {
      vi.stubEnv("VERCEL", "");
      vi.stubEnv("VERCEL_ANALYTICS", "");

      expect(vercelAnalyticsEnabled()).toBe(false);
      expect(shellTypes()).not.toContain(Analytics);
      expect(shellTypes()).not.toContain(SpeedInsights);
    });

    it("honors VERCEL_ANALYTICS=true off Vercel", () => {
      vi.stubEnv("VERCEL", "");
      vi.stubEnv("VERCEL_ANALYTICS", "true");

      expect(vercelAnalyticsEnabled()).toBe(true);
    });

    it("honors VERCEL_ANALYTICS=false on Vercel", () => {
      vi.stubEnv("VERCEL", "1");
      vi.stubEnv("VERCEL_ANALYTICS", " FALSE ");

      expect(vercelAnalyticsEnabled()).toBe(false);
    });
  });
});
