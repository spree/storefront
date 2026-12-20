/** An image for Open Graph: a URL, or a URL with its size and alt text. */
export interface SeoImage {
  url: string;
  width?: number;
  height?: number;
  alt?: string;
}

/**
 * A page's metadata as plain data: the subset of Next.js's `Metadata` these
 * builders fill, with the same shape, so a Next.js `generateMetadata` returns
 * it as is. Nothing here depends on Next.js; other frameworks map the fields
 * to their own head tags.
 */
export interface SeoMetadata {
  /** The base that relative URLs, such as a social image path, resolve against. */
  metadataBase?: URL;
  title?: string | { absolute: string } | { template: string; default: string };
  description?: string;
  keywords?: string;
  alternates?: {
    canonical?: string;
    /** hreflang code (or `x-default`) to URL. */
    languages?: Record<string, string>;
    /** MIME type to URL, such as the page's `text/markdown` version. */
    types?: Record<string, string>;
  };
  openGraph?: {
    type: "website";
    title?: string;
    description?: string;
    url?: string;
    siteName?: string;
    locale?: string;
    images?: Array<string | SeoImage>;
  };
  twitter?: {
    card: "summary" | "summary_large_image";
    title?: string;
    description?: string;
    site?: string;
    images?: string[];
  };
  /** Extra `<meta name content>` tags, such as `product:price:amount`. */
  other?: Record<string, string>;
}
