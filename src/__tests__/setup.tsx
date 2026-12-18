import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// Mock next/navigation's client hooks. unstable_rethrow stays real: data
// helpers call it in their catch blocks to let Next.js signals through.
vi.mock("next/navigation", async (importOriginal) => ({
  unstable_rethrow: (await importOriginal<typeof import("next/navigation")>())
    .unstable_rethrow,
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/us/en",
  useSearchParams: () => new URLSearchParams(),
}));

// Mock next/headers
vi.mock("next/headers", () => ({
  cookies: () => ({
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
  }),
  headers: () => new Map(),
}));

// Mock next/image → plain <img>
vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    const {
      fill,
      priority,
      fetchPriority,
      blurDataURL,
      placeholder,
      unoptimized,
      ...rest
    } = props;
    // biome-ignore lint/performance/noImgElement: test mock for next/image
    // biome-ignore lint/a11y/useAltText: test mock passes through all props including alt
    return <img {...rest} />;
  },
}));

// Mock next/link → plain <a>
vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...rest
  }: {
    children: React.ReactNode;
    href: string;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// jsdom has no pointer capture or scrollIntoView; Radix Select calls both.
// Some suites run in the node environment, where there is no Element.
if (typeof Element !== "undefined") {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
  Element.prototype.scrollIntoView ??= () => {};
}
