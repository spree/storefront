"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { type MouseEvent, useState } from "react";
import { iconButtonClass } from "@/components/ui/close-icon";
import { Heart } from "@/components/ui/icons";
import { LazyOverlay } from "@/components/ui/lazy-overlay";
import { useAuth } from "@/contexts/AuthContext";
import { useWishlist } from "@/contexts/WishlistContext";
import { cn } from "@/lib/utils";
import { extractBasePath } from "@/lib/utils/path";

const importOverlay = () =>
  import("@/components/wishlist/WishlistSignInPrompt").then(
    (mod) => mod.WishlistSignInPrompt,
  );

export interface WishlistButtonProps {
  productId: string;
  variantId: string;
  productName: string;
  className?: string;
}

/**
 * The heart that saves a product to the signed-in customer's wishlist, filled
 * while it is saved. A guest is asked to sign in or create an account, and
 * comes back to this page afterwards.
 */
export function WishlistButton({
  productId,
  variantId,
  productName,
  className,
}: WishlistButtonProps) {
  const t = useTranslations("wishlist");
  const pathname = usePathname();
  const basePath = extractBasePath(pathname);
  const { isAuthenticated } = useAuth();
  const { isSaved, toggle } = useWishlist();
  const [returnTo, setReturnTo] = useState<string | null>(null);
  const saved = isAuthenticated && isSaved(productId, variantId);

  // The heart can sit inside a product card's link: the click stays here.
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (isAuthenticated) {
      toggle(productId, variantId);
      return;
    }
    setReturnTo(`${window.location.pathname}${window.location.search}`);
  };

  return (
    <>
      <button
        type="button"
        aria-pressed={saved}
        aria-label={
          saved
            ? t("remove", { name: productName })
            : t("save", { name: productName })
        }
        onClick={handleClick}
        className={cn(iconButtonClass, className)}
      >
        <Heart weight={saved ? "fill" : "light"} className="size-6" />
      </button>

      <LazyOverlay
        load={importOverlay}
        open={returnTo !== null}
        onCancel={() => setReturnTo(null)}
      >
        {(WishlistSignInPrompt) => (
          <WishlistSignInPrompt
            basePath={basePath}
            returnTo={returnTo}
            onClose={() => setReturnTo(null)}
          />
        )}
      </LazyOverlay>
    </>
  );
}
