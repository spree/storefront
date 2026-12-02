import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { JsonLd } from "@/components/seo/JsonLd";

describe("JsonLd", () => {
  it("keeps store-provided text from closing the script tag", () => {
    const name = 'Tee</script><script>alert("x")</script><!--';
    const html = renderToStaticMarkup(<JsonLd data={{ name }} />);

    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(html).not.toContain("<!--");

    const json = html
      .replace('<script type="application/ld+json">', "")
      .replace("</script>", "");
    expect(JSON.parse(json)).toEqual({ name });
  });
});
