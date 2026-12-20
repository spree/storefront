import type { Category } from "@spree/sdk";

/** A category as the header menus need it: no descriptions or SEO fields. */
export interface NavCategory {
  id: string;
  name: string;
  permalink: string;
  image_url: string | null;
  children: NavCategory[];
}

/** Slims the category tree down to what the menus render. */
export function toNavCategories(categories: Category[]): NavCategory[] {
  return categories.map((category) => ({
    id: category.id,
    name: category.name,
    permalink: category.permalink,
    image_url: category.image_url,
    children: toNavCategories(category.children ?? []),
  }));
}

/** A sale category is shown in the destructive tone. */
export function isSaleCategory(
  category: Pick<NavCategory, "name" | "permalink">,
): boolean {
  return (
    category.permalink.toLowerCase().split("/").includes("sale") ||
    category.name.trim().toLowerCase() === "sale"
  );
}
