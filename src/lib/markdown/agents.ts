export type AgentFamily =
  | "openai"
  | "anthropic"
  | "perplexity"
  | "google"
  | "mistral"
  | "meta"
  | "other";

/**
 * What a bot does, as its vendor describes it: crawls for model training,
 * indexes for an AI search product, fetches a page because a user asked, or
 * browses on a user's behalf as an agent.
 */
export type AgentKind = "training" | "search" | "user" | "agent" | "ads";

export interface AgentMatch {
  family: AgentFamily;
  /** The vendor's token as it appears in the User-Agent; null for "other". */
  bot: string | null;
  kind: AgentKind | null;
}

/**
 * User-Agent tokens from each vendor's own crawler documentation, read on
 * 2026-12-15. Re-check these pages when adding a token; vendors rename them.
 * - OpenAI: https://developers.openai.com/api/docs/bots
 * - Anthropic: https://support.claude.com/en/articles/8896518
 * - Perplexity: https://docs.perplexity.ai/guides/bots
 * - Google: https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers
 *   and …/google-user-triggered-fetchers (`Google-Extended` is a robots.txt
 *   token only and never appears in a User-Agent)
 * - Mistral: https://docs.mistral.ai/robots
 * - Meta: https://developers.facebook.com/docs/sharing/webmasters/web-crawlers/
 */
const AGENT_TOKENS: ReadonlyArray<readonly [string, AgentFamily, AgentKind]> = [
  ["GPTBot", "openai", "training"],
  ["OAI-SearchBot", "openai", "search"],
  ["ChatGPT-User", "openai", "user"],
  ["OAI-AdsBot", "openai", "ads"],
  ["ClaudeBot", "anthropic", "training"],
  ["Claude-SearchBot", "anthropic", "search"],
  ["Claude-User", "anthropic", "user"],
  ["Claude-Agent", "anthropic", "agent"],
  ["PerplexityBot", "perplexity", "search"],
  ["Perplexity-User", "perplexity", "user"],
  ["Google-CloudVertexBot", "google", "search"],
  ["Google-Agent", "google", "agent"],
  ["Google-GeminiNotebook", "google", "user"],
  ["MistralAI-Training", "mistral", "training"],
  ["MistralAI-Index", "mistral", "search"],
  ["MistralAI-User", "mistral", "user"],
  ["Meta-ExternalAgent", "meta", "training"],
  ["Meta-WebIndexer", "meta", "search"],
  ["Meta-ExternalFetcher", "meta", "user"],
];

const OTHER: AgentMatch = { family: "other", bot: null, kind: null };

/** A token stands alone: not part of a longer token such as `XClaudeBot`. */
const TOKEN_PATTERNS = AGENT_TOKENS.map(([token, family, kind]) => ({
  pattern: new RegExp(`(?:^|[^\\w-])${token}(?=$|[^\\w-])`, "i"),
  match: { family, bot: token, kind } satisfies AgentMatch,
}));

/** The AI agent a User-Agent header names, or "other". */
export function classifyAgent(userAgent: string | null): AgentMatch {
  if (!userAgent) return OTHER;
  for (const { pattern, match } of TOKEN_PATTERNS) {
    if (pattern.test(userAgent)) return match;
  }
  return OTHER;
}
