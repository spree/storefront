"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useOpenOnceMounted } from "@/hooks/useLazyOverlay";

interface WishlistSignInPromptProps {
  basePath: string;
  /** The page to come back to after signing in; the prompt is open while set. */
  returnTo: string | null;
  onClose: () => void;
}

/** Asks a guest to sign in or register before saving. Loaded on demand. */
export function WishlistSignInPrompt({
  basePath,
  returnTo,
  onClose,
}: WishlistSignInPromptProps) {
  const t = useTranslations("wishlist");
  const open = useOpenOnceMounted(returnTo !== null);
  const redirectQuery = returnTo
    ? `?redirect=${encodeURIComponent(returnTo)}`
    : "";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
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
              onClick={onClose}
            >
              {t("signIn")}
            </Link>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link
              href={`${basePath}/account/register${redirectQuery}`}
              onClick={onClose}
            >
              {t("createAccount")}
            </Link>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
