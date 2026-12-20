import Image from "next/image";
import { cn } from "@/lib/utils";

interface CountryFlagProps {
  /** ISO 3166-1 alpha-2 code, any case. */
  country: string;
  className?: string;
}

/**
 * A round country flag from /public/flags/1x1. Decorative: the country's
 * name always sits beside it.
 */
export function CountryFlag({ country, className }: CountryFlagProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-block size-4 shrink-0 overflow-hidden rounded-full border border-border bg-background",
        className,
      )}
    >
      <Image
        src={`/flags/1x1/${country.toLowerCase()}.svg`}
        alt=""
        fill
        sizes="20px"
        className="object-cover"
        unoptimized
      />
    </span>
  );
}
