import Image from "next/image";
import { cn } from "@/lib/utils";

interface StoreLogoProps {
  name: string;
  /** The logo uploaded in Spree Admin → Settings → Store, if any. */
  logoUrl?: string | null;
  className?: string;
}

/**
 * The store's logo for the site and checkout headers: the uploaded image,
 * else the store's name. The image keeps its own shape at a fixed height.
 * SVGs skip the image optimizer, which refuses them.
 */
export function StoreLogo({ name, logoUrl, className }: StoreLogoProps) {
  if (logoUrl) {
    return (
      <Image
        src={logoUrl}
        alt={name}
        title={name}
        width={160}
        height={32}
        className={cn("h-8 w-auto max-w-40 object-contain", className)}
        unoptimized={isSvgUrl(logoUrl)}
        fetchPriority="high"
        loading="eager"
      />
    );
  }

  return (
    <span
      title={name}
      className={cn(
        "text-xl leading-none font-normal uppercase tracking-tight",
        className,
      )}
    >
      {name}
    </span>
  );
}

/** Whether a logo URL points at an SVG, ignoring any query string. */
function isSvgUrl(url: string): boolean {
  return new URL(url, "https://store.invalid").pathname
    .toLowerCase()
    .endsWith(".svg");
}
