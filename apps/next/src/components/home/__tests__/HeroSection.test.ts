import { describe, expect, it } from "vitest";
import {
  type HeroCollection,
  heroContent,
} from "@/components/home/HeroSection";

const fallback = {
  eyebrow: "New arrivals",
  title: "Shaped by sunlight",
  description: "Store copy",
  cta: "Shop the collection",
};

function collection(overrides: Partial<HeroCollection> = {}): HeroCollection {
  return {
    name: "Summer Edit",
    permalink: "summer-edit",
    description: "",
    image_url: null,
    image_alt: null,
    custom_fields: [],
    ...overrides,
  };
}

describe("heroContent", () => {
  it("uses the store copy and links to all products without a collection", () => {
    expect(heroContent(null, "/us/en", fallback)).toEqual({
      eyebrow: "New arrivals",
      title: "Shaped by sunlight",
      description: "Store copy",
      ctaLabel: "Shop the collection",
      href: "/us/en/products",
      imageUrl: null,
      imageAlt: "",
    });
  });

  it("builds the hero from the collection and its custom fields", () => {
    const content = heroContent(
      collection({
        description: "An easy edit.",
        image_url: "https://cdn.example/summer.jpg",
        image_alt: "Two people in sunlight",
        custom_fields: [
          {
            id: "cf_1",
            label: "Hero headline",
            field_type: "short_text",
            key: "custom.hero_headline",
            value: "Shaped by sunlight",
            display_value: "Shaped by sunlight",
          },
          {
            id: "cf_2",
            label: "Hero CTA",
            field_type: "short_text",
            key: "custom.hero_cta_label",
            value: "Shop the edit",
            display_value: "Shop the edit",
          },
        ],
      }),
      "/us/en",
      fallback,
    );

    expect(content).toEqual({
      eyebrow: "Summer Edit",
      title: "Shaped by sunlight",
      description: "An easy edit.",
      ctaLabel: "Shop the edit",
      href: "/us/en/collections/summer-edit",
      imageUrl: "https://cdn.example/summer.jpg",
      imageAlt: "Two people in sunlight",
    });
  });

  it("makes the name the headline and drops what the collection lacks", () => {
    expect(heroContent(collection(), "/us/en", fallback)).toEqual({
      eyebrow: null,
      title: "Summer Edit",
      description: null,
      ctaLabel: "Shop the collection",
      href: "/us/en/collections/summer-edit",
      imageUrl: null,
      imageAlt: "",
    });
  });
});
