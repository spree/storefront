"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  headerCountBadgeClass,
  headerIconActionClass,
} from "@/components/layout/link-styles";
import { Heart } from "@/components/ui/icons";
import { useWishlist } from "@/contexts/WishlistContext";
import { cn } from "@/lib/utils";

interface WishlistLinkProps {
  href: string;
  className?: string;
}

/** The header heart: opens the wishlist, with the number of saved items. */
export function WishlistLink({ href, className }: WishlistLinkProps) {
  const t = useTranslations("header");
  const { count } = useWishlist();

  return (
    <Link
      href={href}
      aria-label={t("wishlist")}
      className={cn(headerIconActionClass, className)}
    >
      <Heart aria-hidden="true" className="size-6" />
      {count > 0 && (
        <span aria-hidden="true" className={headerCountBadgeClass}>
          {count}
        </span>
      )}
    </Link>
  );
}
