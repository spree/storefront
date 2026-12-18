"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { type MouseEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { iconButtonClass } from "@/components/ui/close-icon";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Heart } from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import { useWishlist } from "@/contexts/WishlistContext";
import { cn } from "@/lib/utils";
import { extractBasePath } from "@/lib/utils/path";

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

  const redirectQuery = returnTo
    ? `?redirect=${encodeURIComponent(returnTo)}`
    : "";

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

      <Dialog
        open={returnTo !== null}
        onOpenChange={(open) => {
          if (!open) setReturnTo(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("signInTitle")}</DialogTitle>
            <DialogDescription>{t("signInDescription")}</DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex flex-col gap-3">
            <Button asChild className="w-full">
              <Link
                href={`${basePath}/account${redirectQuery}`}
                // Next keeps this page's state for the way back, so close
                // the prompt now or it is still open after sign-in.
                onClick={() => setReturnTo(null)}
              >
                {t("signIn")}
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full">
              <Link
                href={`${basePath}/account/register${redirectQuery}`}
                onClick={() => setReturnTo(null)}
              >
                {t("createAccount")}
              </Link>
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
