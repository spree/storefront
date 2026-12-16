import { describe, expect, it } from "vitest";
import { buildPolicyMarkdown } from "@/lib/markdown/policies";

const pageUrl = "https://shop.example/us/en/policies/returns-policy";

describe("buildPolicyMarkdown", () => {
  it("gives the policy's rich text as Markdown", () => {
    expect(
      buildPolicyMarkdown(
        {
          name: "Returns Policy",
          body: "Plain body",
          body_html:
            "<p>Return within <b>30 days</b>.</p><ul><li>Unworn</li><li>Tagged</li></ul>",
          updated_at: "2026-11-02T10:00:00Z",
        },
        { pageUrl },
      ),
    ).toBe(`# Returns Policy

- Page: https://shop.example/us/en/policies/returns-policy
- Last updated: 2026-11-02

Return within 30 days.

- Unworn
- Tagged
`);
  });

  it("falls back to the plain body", () => {
    const markdown = buildPolicyMarkdown(
      {
        name: "Shipping",
        body: "Ships in 2 days.\n# Not a heading",
        body_html: null,
        updated_at: "not a date",
      },
      { pageUrl },
    );

    expect(markdown).toContain("Ships in 2 days.\n\n\\# Not a heading\n");
    expect(markdown).not.toContain("Last updated");
  });

  it("says when the policy has no content, and escapes its name", () => {
    const markdown = buildPolicyMarkdown(
      {
        name: "[Terms](javascript:alert(1))",
        body: null,
        body_html: "<p> </p>",
        updated_at: "2026-11-02T10:00:00Z",
      },
      { pageUrl },
    );

    expect(markdown).toMatch(/^# \\\[Terms\\\]\(javascript:alert\(1\)\)\n/);
    expect(markdown).toContain("This policy has no content yet.\n");
  });
});
