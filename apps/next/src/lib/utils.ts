import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge that knows the theme's own font sizes (`text-display`,
 * `text-body` in globals.css). Without them it reads those classes as
 * colours and drops one whenever a `text-<colour>` class sits beside it.
 */
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ["display", "body"] } },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
