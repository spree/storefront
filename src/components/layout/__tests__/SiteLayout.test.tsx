import {
  Children,
  Fragment,
  type ReactElement,
  type ReactNode,
  Suspense,
} from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/data/categories", () => ({ getCategories: vi.fn() }));
vi.mock("@/lib/data/policy-links", () => ({ getPolicyLinks: vi.fn() }));
vi.mock("@/components/layout/Header", () => ({
  Header: () => null,
  HeaderMobileMenu: () => null,
}));
vi.mock("@/components/layout/SkipLink", () => ({
  MainContent: () => null,
  SkipLink: () => null,
}));
vi.mock("@/components/layout/Footer", () => ({
  Footer: () => null,
  FooterCategoryLinks: () => null,
  FooterPolicyLinks: () => null,
}));

import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { MainContent, SkipLink } from "@/components/layout/SkipLink";
import { SiteFooter, SiteLayout } from "../SiteLayout";

interface LayoutElementProps {
  children?: ReactNode;
  mobileNavigation?: ReactElement<{ fallback: ReactNode }>;
  categoryLinks?: ReactElement<{ fallback: ReactNode }>;
  policyLinks?: ReactElement<{ fallback: ReactNode }>;
  fallback?: ReactNode;
}

describe("SiteLayout", () => {
  it("renders a skip link first and keeps page chrome outside the category navigation Suspense boundaries", () => {
    const content = <section>Storefront content</section>;
    const layout = SiteLayout({
      children: content,
      country: "us",
      locale: "en",
    }) as ReactElement<LayoutElementProps>;

    expect(layout.type).toBe(Fragment);

    const [skipLink, header, hiddenNavigation, main, footer] = Children.toArray(
      layout.props.children,
    ) as ReactElement<LayoutElementProps>[];

    expect(skipLink.type).toBe(SkipLink);
    expect(header.type).toBe(Header);
    expect(hiddenNavigation.type).toBe(Suspense);
    expect(main.type).toBe(MainContent);
    expect(main.props.children).toBe(content);
    expect(footer.type).toBe(SiteFooter);

    const mobileNavigation = header.props.mobileNavigation;

    expect(mobileNavigation?.type).toBe(Suspense);
    expect(mobileNavigation?.props.fallback).not.toBeNull();
    expect(hiddenNavigation.props.fallback).toBeNull();
  });
});

describe("SiteFooter", () => {
  it("streams its links in behind their own boundaries", () => {
    const footer = SiteFooter({
      country: "us",
      locale: "en",
    }) as ReactElement<LayoutElementProps>;

    expect(footer.type).toBe(Footer);

    const categoryLinks = footer.props.categoryLinks;
    expect(categoryLinks?.type).toBe(Suspense);
    expect(categoryLinks?.props.fallback).not.toBeNull();

    // Policy links stream in behind their own boundary and render nothing
    // while they load, so a slow or failed policy list never holds the footer.
    const policyLinks = footer.props.policyLinks;
    expect(policyLinks?.type).toBe(Suspense);
    expect(policyLinks?.props.fallback).toBeNull();
  });
});
