import { describe, expect, it } from "vitest";
import { classifyAgent } from "@/lib/markdown/agents";

describe("classifyAgent", () => {
  // Example User-Agent strings from each vendor's crawler documentation.
  it.each([
    [
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.4; +https://openai.com/gptbot",
      "openai",
      "GPTBot",
      "training",
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36; compatible; OAI-SearchBot/1.4; +https://openai.com/searchbot",
      "openai",
      "OAI-SearchBot",
      "search",
    ],
    [
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
      "openai",
      "ChatGPT-User",
      "user",
    ],
    [
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
      "anthropic",
      "ClaudeBot",
      "training",
    ],
    ["Claude-User/1.0", "anthropic", "Claude-User", "user"],
    ["Claude-SearchBot/1.0", "anthropic", "Claude-SearchBot", "search"],
    [
      "Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
      "perplexity",
      "PerplexityBot",
      "search",
    ],
    [
      "Mozilla/5.0 (compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)",
      "perplexity",
      "Perplexity-User",
      "user",
    ],
    [
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko; compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent) Chrome/120.0.0.0 Safari/537.36",
      "google",
      "Google-Agent",
      "agent",
    ],
    [
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; MistralAI-User/1.0; +https://docs.mistral.ai/robots)",
      "mistral",
      "MistralAI-User",
      "user",
    ],
    ["meta-externalfetcher/1.1", "meta", "Meta-ExternalFetcher", "user"],
    ["meta-externalagent/1.1", "meta", "Meta-ExternalAgent", "training"],
  ])("names %s", (userAgent, family, bot, kind) => {
    expect(classifyAgent(userAgent)).toEqual({ family, bot, kind });
  });

  it.each([
    null,
    "",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
    "curl/8.4.0",
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    // A token inside a longer one is not that bot.
    "NotGPTBot/1.0",
    "Claude-UserX/1.0",
  ])("classes %j as other", (userAgent) => {
    expect(classifyAgent(userAgent)).toEqual({
      family: "other",
      bot: null,
      kind: null,
    });
  });
});
