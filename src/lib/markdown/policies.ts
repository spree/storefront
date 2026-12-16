import type { Policy } from "@spree/sdk";
import type { MarkdownPageContext } from "@/lib/markdown/pages";
import {
  escapeLinkUrl,
  htmlToMarkdown,
  inlineText,
  plainTextToMarkdown,
} from "@/lib/markdown/text";

/** The date part of an ISO 8601 timestamp, or null for anything else. */
function isoDate(timestamp: string | null | undefined): string | null {
  return timestamp?.match(/^\d{4}-\d{2}-\d{2}(?=T|$)/)?.[0] ?? null;
}

/**
 * A policy page, such as returns or shipping, as Markdown: its name and
 * body, from the rich text when the store has it, as the page shows it.
 */
export function buildPolicyMarkdown(
  policy: Pick<Policy, "name" | "body" | "body_html" | "updated_at">,
  { pageUrl }: Pick<MarkdownPageContext, "pageUrl">,
): string {
  const body = policy.body_html
    ? htmlToMarkdown(policy.body_html)
    : plainTextToMarkdown(policy.body ?? "");
  const updated = isoDate(policy.updated_at);

  const lines = [
    `# ${inlineText(policy.name)}`,
    "",
    `- Page: ${escapeLinkUrl(pageUrl)}`,
    ...(updated ? [`- Last updated: ${updated}`] : []),
    "",
    body || "This policy has no content yet.",
  ];
  return `${lines.join("\n").trimEnd()}\n`;
}
