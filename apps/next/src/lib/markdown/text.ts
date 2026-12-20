/** Characters that could start markup anywhere in a line. */
const INLINE_MARKUP = /[\\`*_[\]<>#|~]/g;

/** Marks a list item while HTML is turned into lines. Never in output. */
const ITEM = "\u0000";

// Each tag pattern also matches an unclosed tag to the end of the text, so
// a long run of unclosed tags is removed in one pass instead of rescanned.
const BLOCK_TAG =
  /<\/?(?:p|div|h[1-6]|ul|ol|li|blockquote|pre|table|tr|section|article|header|footer)\b[^>]*(?:>|$)|<br\s*\/?>/gi;
const SCRIPT_OR_STYLE =
  /<(script|style)\b[^>]*(?:>[\s\S]*?(?:<\/\1\s*>|$)|$)/gi;
const COMMENT = /<!--[\s\S]*?(?:-->|$)/g;
const LIST_ITEM = /<li\b[^>]*(?:>|$)/gi;
/** Any other tag, comment or declaration; a lone `<` stays text. */
const TAG = /<[a-z!/?][^>]*(?:>|$)/gi;

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/**
 * Store-provided text as one line of literal Markdown: line breaks become
 * spaces and every character that could start markup is escaped, so a name
 * cannot add a heading, link, image or HTML.
 */
export function inlineText(text: string): string {
  return text.replace(/\s+/g, " ").trim().replace(INLINE_MARKUP, "\\$&");
}

/** One line of text that cannot start a list, heading or rule. */
function paragraphLine(line: string): string {
  return inlineText(line)
    .replace(/^[-+=]/, "\\$&")
    .replace(/^(\d+)([.)])/, "$1\\$2");
}

/** Plain text, one paragraph per line, escaped like `inlineText`. */
export function plainTextToMarkdown(text: string): string {
  return text.split("\n").map(paragraphLine).filter(Boolean).join("\n\n");
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, ref: string) => {
    if (!ref.startsWith("#")) return ENTITIES[ref.toLowerCase()] ?? match;
    const code = /^#x/i.test(ref)
      ? Number.parseInt(ref.slice(2), 16)
      : Number.parseInt(ref.slice(1), 10);
    const valid =
      code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff);
    return valid ? String.fromCodePoint(code) : "�";
  });
}

/**
 * Rich text from the Store API as plain Markdown: paragraphs and list items
 * survive, every other tag is dropped, and the text is escaped like
 * `inlineText`. No HTML from the store reaches the output.
 */
export function htmlToMarkdown(html: string): string {
  const text = html
    .replaceAll(ITEM, "")
    .replace(SCRIPT_OR_STYLE, "")
    .replace(COMMENT, "")
    .replace(LIST_ITEM, `\n${ITEM}`)
    .replace(BLOCK_TAG, "\n")
    .replace(TAG, "");
  const lines = decodeEntities(text)
    .replace(new RegExp(`${ITEM}\\s+`, "g"), ITEM)
    .split("\n");

  let markdown = "";
  let previousWasItem = false;
  for (const line of lines) {
    const isItem = line.startsWith(ITEM);
    // An empty item leaves its marker joined to the next one, so drop them all.
    const content = paragraphLine(line.replaceAll(ITEM, ""));
    if (!content) continue;
    if (markdown) markdown += isItem && previousWasItem ? "\n" : "\n\n";
    markdown += isItem ? `- ${content}` : content;
    previousWasItem = isItem;
  }
  return markdown;
}

/** Percent-encode the characters that would end a Markdown link target. */
export function escapeLinkUrl(url: string): string {
  return url.replace(
    /[ \t\r\n()<>]/g,
    (char) =>
      `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`,
  );
}

/**
 * Whether a URL may be a link or image target: an `http(s)` URL or a path on
 * this site. Anything else, such as `javascript:`, `data:` or `//host`, may not.
 */
export function isSafeUrl(url: string): boolean {
  return /^https?:\/\//i.test(url) || /^\/(?![/\\])/.test(url);
}

/**
 * A Markdown link whose text and target are both safe. A target that is not
 * safe leaves the text alone, unlinked.
 */
export function markdownLink(text: string, url: string): string {
  if (!isSafeUrl(url)) return inlineText(text);
  return `[${inlineText(text) || escapeLinkUrl(url)}](${escapeLinkUrl(url)})`;
}

/** Store text as a code span, which shows every character literally. */
export function codeSpan(text: string): string {
  const value = text.replace(/\s+/g, " ").trim();
  const longestRun = Math.max(
    0,
    ...(value.match(/`+/g) ?? []).map((run) => run.length),
  );
  const fence = "`".repeat(longestRun + 1);
  const pad = value.startsWith("`") || value.endsWith("`") ? " " : "";
  return `${fence}${pad}${value}${pad}${fence}`;
}
