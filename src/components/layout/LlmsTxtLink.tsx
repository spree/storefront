"use client";

import { useSelectedLayoutSegment } from "next/navigation";

/**
 * Points agents at the store index with `<link rel="describedby">`
 * (https://llmstxt.org). It is rendered in the document's `<head>`, because
 * one rendered by the storefront layout streams into the body, where an agent
 * that reads only `<head>` misses it. Only on `(storefront)` pages: the file
 * covers the public shop, not checkout or the wholesale portal.
 *
 * Render it from the `[country]/[locale]` layout, inside its Suspense boundary:
 * reading the segment outside one fails the build of a route with parameters.
 */
export function LlmsTxtLink() {
  if (useSelectedLayoutSegment() !== "(storefront)") return null;
  return <link rel="describedby" href="/llms.txt" type="text/plain" />;
}
