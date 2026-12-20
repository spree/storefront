/** The Markdown version of a storefront page URL (without its query string). */
export function markdownUrl(pageUrl: string): string {
  return `${pageUrl}.md`;
}
