import type { Product } from "@spree/sdk";
import { buildProductJsonLd } from "@spree/storefront/seo";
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

  it("keeps a product's brand from closing the script tag", () => {
    const brand = 'Acme</script><script>alert("x")</script>';
    const data = buildProductJsonLd(
      {
        name: "Tee",
        custom_fields: [
          {
            id: "cf_1",
            label: "Brand",
            field_type: "short_text",
            key: "custom.brand",
            value: brand,
          },
        ],
      } as unknown as Product,
      "https://shop.example/products/tee",
    );
    const html = renderToStaticMarkup(<JsonLd data={data} />);

    expect(html.match(/<\/script>/g)).toHaveLength(1);
    const json = html
      .replace('<script type="application/ld+json">', "")
      .replace("</script>", "");
    expect(JSON.parse(json).brand).toEqual({ "@type": "Brand", name: brand });
  });
});
