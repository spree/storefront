"use client";

import type { CreditCard as SpreeCreditCard } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { CreditCard, Trash2 } from "@/components/ui/icons";
import { deleteCreditCard } from "@/lib/data/credit-cards";
import { getCardLabel } from "@/lib/utils/credit-card";
import { AccountPill, AccountSurface } from "./AccountUi";

function CreditCardItem({
  card,
  onDelete,
}: {
  card: SpreeCreditCard;
  onDelete: () => void;
}) {
  const t = useTranslations("creditCards");
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDelete();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AccountSurface>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="mt-1 shrink-0 text-muted-foreground">
            <CreditCard aria-hidden="true" className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-body font-light text-foreground">
                {t("cardEndingIn", {
                  label: getCardLabel(card.brand),
                  digits: card.last4,
                })}
              </h2>
              {card.default && <AccountPill>{t("default")}</AccountPill>}
            </div>
            <p className="mt-2 text-body font-light text-muted-foreground">
              {t("cardExpires", {
                month: String(card.month).padStart(2, "0"),
                year: String(card.year),
              })}
            </p>
            {card.name && (
              <p className="mt-1 text-body font-light text-muted-foreground">
                {card.name}
              </p>
            )}
          </div>
        </div>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={deleting}
            >
              <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
              {deleting ? t("removing") : t("remove")}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t("removePaymentMethodTitle")}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t("confirmRemoveDescription", {
                  label: getCardLabel(card.brand),
                  digits: card.last4,
                })}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={handleDelete}
                data-agent-confirm={t("removePaymentMethodTitle")}
              >
                {t("remove")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AccountSurface>
  );
}

interface CreditCardListProps {
  initialCards: SpreeCreditCard[];
}

export function CreditCardList({ initialCards }: CreditCardListProps) {
  const t = useTranslations("creditCards");
  const [cards, setCards] = useState<SpreeCreditCard[]>(initialCards);

  const handleDelete = async (id: string) => {
    const result = await deleteCreditCard(id);
    if (result.success) {
      setCards((prev) => prev.filter((card) => card.id !== id));
    } else {
      alert(t("failedToRemove"));
    }
  };

  return (
    <div className="space-y-4">
      {cards.map((card) => (
        <CreditCardItem
          key={card.id}
          card={card}
          onDelete={() => handleDelete(card.id)}
        />
      ))}
    </div>
  );
}
