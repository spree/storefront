import { describe, expect, it } from "vitest";
import {
  codeSpan,
  htmlToMarkdown,
  inlineText,
  markdownLink,
  plainTextToMarkdown,
} from "@/lib/markdown/text";

describe("inlineText", () => {
  it("keeps text on one line and escapes markup", () => {
    expect(inlineText(" Tee\n\t*new* [x](y) <b>|~`_#\\ ")).toBe(
      "Tee \\*new\\* \\[x\\](y) \\<b\\>\\|\\~\\`\\_\\#\\\\",
    );
  });
});

describe("plainTextToMarkdown", () => {
  it("makes each line a paragraph that cannot start a block", () => {
    expect(plainTextToMarkdown("- one\n\n+ two\n=== \n3. three\n4) four")).toBe(
      "\\- one\n\n\\+ two\n\n\\===\n\n3\\. three\n\n4\\) four",
    );
  });
});

describe("htmlToMarkdown", () => {
  it("keeps paragraphs and list items and drops other tags", () => {
    expect(
      htmlToMarkdown(
        "<div>Soft <strong>cotton</strong>.<br>Machine wash.</div><ul><li><p>Light</p></li><li>Warm</li></ul><p>Made in Portugal.</p>",
      ),
    ).toBe(
      "Soft cotton.\n\nMachine wash.\n\n- Light\n- Warm\n\nMade in Portugal.",
    );
  });

  it("skips empty list items without leaving a marker in the text", () => {
    expect(htmlToMarkdown("<ul><li></li><li>Warm</li></ul>")).toBe("- Warm");
    expect(
      htmlToMarkdown("<ul><li><br></li><li> </li><li>Warm</li><li></li></ul>"),
    ).toBe("- Warm");
  });

  it("decodes entities after removing tags, so encoded markup stays text", () => {
    expect(
      htmlToMarkdown(
        "A&nbsp;&amp;&#32;B &#x27;C&#39; &lt;img&gt; &bogus; &#0;",
      ),
    ).toBe("A & B 'C' \\<img\\> &bogus; \uFFFD");
  });

  it("drops unclosed and nested tags without leaving markup", () => {
    // What is left, `<scrok`, is an unclosed tag, dropped to the end.
    expect(htmlToMarkdown("<scr<script>ipt>alert(1)</script>ok")).toBe("");
    expect(htmlToMarkdown("Keep <b>this</b> <p class='x' and the rest")).toBe(
      "Keep this",
    );
    expect(htmlToMarkdown("1 < 2 and <3")).toBe("1 \\< 2 and \\<3");
    expect(htmlToMarkdown("A<script>alert(1)")).toBe("A");
    expect(htmlToMarkdown("A<!-- never closed <b>x</b>")).toBe("A");
  });

  it("takes linear time on long runs of unclosed tags", () => {
    const started = Date.now();
    for (const open of ["<a ", "<p ", "<!--", "<script", "<li "]) {
      htmlToMarkdown(open.repeat(50_000));
    }
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("drops scripts, styles and comments with their content", () => {
    expect(
      htmlToMarkdown(
        "<style>p{}</style>Hi<!-- note --><script>alert(1)</script>",
      ),
    ).toBe("Hi");
  });
});

describe("markdownLink", () => {
  it("escapes the text and encodes the target", () => {
    expect(markdownLink("A ] B", "/c/a (b)")).toBe("[A \\] B](/c/a%20%28b%29)");
  });

  it("links only web URLs and paths on this site", () => {
    expect(markdownLink("A", "HTTPS://shop.example/a")).toBe(
      "[A](HTTPS://shop.example/a)",
    );
    for (const url of [
      "javascript:alert(1)",
      "data:text/html,x",
      "//evil.example",
      "/\\evil.example",
      "c/relative",
    ]) {
      expect(markdownLink("A *b*", url)).toBe("A \\*b\\*");
    }
  });
});

describe("codeSpan", () => {
  it("uses a fence longer than any backtick run inside", () => {
    expect(codeSpan("SKU-1")).toBe("`SKU-1`");
    expect(codeSpan("A``B")).toBe("```A``B```");
    expect(codeSpan("`A")).toBe("`` `A ``");
  });
});
