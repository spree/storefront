/**
 * How a Markdown request reached its handler: through a page's `.md` URL, or
 * at the page's own URL with an `Accept` header that asks for Markdown.
 */
export type MarkdownVia = "md-url" | "accept";

/**
 * A rewrite from a page's `.md` URL to the handler that answers it, in the
 * shape of a Next.js rewrite: `source` and `destination` in path-to-regexp
 * syntax.
 */
export interface MarkdownRewrite {
  source: string;
  destination: string;
}

interface CompiledRewrite {
  pattern: RegExp;
  destination: string;
}

/**
 * Compiles a rewrite `source` in the subset of path-to-regexp syntax that
 * the Markdown rewrites use: literal text, `:name` (one segment) and `:name+`
 * (one or more segments). Null for any other syntax; a test checks that
 * every entry compiles and routes exactly as Next.js routes its `.md` URL.
 */
export function compileRewriteSource(source: string): RegExp | null {
  if (/[(){}*?]|:\w+[^\w/+.]/.test(source)) return null;
  let pattern = "";
  let rest = source;
  while (rest) {
    const param = rest.match(/^:(\w+)(\+?)/);
    if (param) {
      pattern += param[2]
        ? `(?<${param[1]}>[^/]+(?:/[^/]+)*?)`
        : `(?<${param[1]}>[^/]+?)`;
      rest = rest.slice(param[0].length);
    } else {
      pattern += rest[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      rest = rest.slice(1);
    }
  }
  // Case-sensitive, like the App Router routes of the pages themselves: a
  // page URL in another case has no HTML page, so it gets no Markdown either.
  return new RegExp(`^${pattern}$`);
}

/**
 * Routes HTML page URL paths to their Markdown handlers: the returned
 * function gives the destination `rewrites` give the page's `.md` URL, when
 * that page has a Markdown version, and null for every other path. Rewrites
 * in syntax `compileRewriteSource` does not read are skipped.
 */
export function createMarkdownRouter(
  rewrites: readonly MarkdownRewrite[],
): (pathname: string) => string | null {
  const compiled: CompiledRewrite[] = rewrites.flatMap(
    ({ source, destination }) => {
      const pattern = compileRewriteSource(source);
      return pattern ? [{ pattern, destination }] : [];
    },
  );
  return (pathname) => {
    const mdPath = `${pathname}.md`;
    for (const { pattern, destination } of compiled) {
      const groups = mdPath.match(pattern)?.groups;
      if (groups) {
        return destination.replace(
          /:(\w+)\+?/g,
          (token, name: string) => groups[name] ?? token,
        );
      }
    }
    return null;
  };
}

/** The q-value of a media range parameter list, 1 when it has none. */
function qualityOf(params: string[]): number {
  for (const param of params) {
    const [key, value] = param.split("=").map((s) => s.trim());
    if (key.toLowerCase() === "q") {
      const q = Number(value);
      return Number.isFinite(q) ? Math.min(Math.max(q, 0), 1) : 0;
    }
  }
  return 1;
}

/**
 * Whether an `Accept` header asks for Markdown: it names `text/markdown`
 * with a q-value above zero, at least as high as that of an explicit
 * `text/html`. Wildcard ranges such as `text/*` never count, so browsers,
 * which do not name `text/markdown`, keep getting HTML. A tie with
 * `text/html` goes to Markdown: only an agent names `text/markdown`.
 */
export function acceptsMarkdown(accept: string | null): boolean {
  if (!accept) return false;
  let markdown = 0;
  let html = 0;
  for (const range of accept.split(",")) {
    const [type, ...params] = range.split(";");
    const mediaType = type.trim().toLowerCase();
    if (mediaType === "text/markdown") {
      markdown = Math.max(markdown, qualityOf(params));
    } else if (mediaType === "text/html") {
      html = Math.max(html, qualityOf(params));
    }
  }
  return markdown > 0 && markdown >= html;
}
