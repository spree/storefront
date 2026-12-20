"use client";

import type { Cart } from "@spree/sdk";
import { useTranslations } from "next-intl";
import {
  type Ref,
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  CheckoutSectionHeader,
  checkoutFieldClassName,
} from "@/components/checkout/CheckoutSection";
import { Loader2 } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const FIELD_ID = "po-number";
const ERROR_ID = "po-number-errors";
const HINT_ID = "po-number-hint";

export interface PurchaseOrderSectionHandle {
  /**
   * Persists what is typed but not yet saved. Place Order awaits this, so a
   * reference the buyer typed and never blurred out of still reaches the cart
   * before its requirements are read.
   *
   * @returns whether the cart now holds what the field shows — false when a
   *   pending write failed, in which case the cart still carries the previous
   *   reference and must not be placed on it.
   */
  flush: () => Promise<boolean>;
}

interface PurchaseOrderSectionProps {
  ref?: Ref<PurchaseOrderSectionHandle>;
  cart: Cart;
  onSave: (poNumber: string) => Promise<boolean>;
  processing?: boolean;
  errors?: string[];
}

/**
 * The buyer's own purchase-order reference, which their accounting reconciles
 * the order, the invoice and the payment against.
 *
 * Shown to company buyers only. A company may require one, and the server then
 * refuses to complete the checkout without it — leaving the field out is what
 * stranded those buyers at Place Order.
 */
export function PurchaseOrderSection({
  ref,
  cart,
  onSave,
  processing,
  errors,
}: PurchaseOrderSectionProps) {
  const t = useTranslations("checkout");
  const tc = useTranslations("common");

  const [poNumber, setPoNumber] = useState(cart.po_number ?? "");
  const [saving, setSaving] = useState(false);
  const [answered, setAnswered] = useState(false);
  const [reported, setReported] = useState(errors);
  if (errors !== reported) {
    setReported(errors);
    setAnswered(false);
  }

  // What the cart is known to hold, so a blur that changed nothing — and the
  // flush before Place Order — cost no round-trip.
  const savedRef = useRef((cart.po_number ?? "").trim());
  const poNumberRef = useRef(poNumber);
  poNumberRef.current = poNumber;

  const queueRef = useRef<Promise<boolean> | null>(null);

  const save = useCallback((): Promise<boolean> => {
    const write = async (): Promise<boolean> => {
      let value = poNumberRef.current.trim();
      if (value === savedRef.current) return true;

      setSaving(true);
      try {
        // Goes round again when the field moved while the write was in
        // flight — the buyer may still be correcting the reference after
        // pressing Place Order, and success here means the cart holds what
        // the field shows, not merely what it showed when this started.
        while (value !== savedRef.current) {
          // Left unrecorded on failure, so the next blur or the flush below
          // retries rather than reporting a number the cart never took.
          if (!(await onSave(value))) return false;
          savedRef.current = value;
          setAnswered(value !== "");
          value = poNumberRef.current.trim();
        }
        return true;
      } finally {
        setSaving(false);
      }
    };

    // Queued behind what is already writing rather than racing it: the field
    // and `savedRef` are read once that settles, so the cart ends up holding
    // the value last typed — and a flush right after a blur usually finds
    // nothing left to send.
    const result = queueRef.current?.then(write) ?? write();
    queueRef.current = result.catch(() => false);
    return result;
  }, [onSave]);

  useImperativeHandle(ref, () => ({ flush: save }), [save]);

  const required = cart.po_number_required;
  const invalid = !!errors && errors.length > 0 && !answered;
  const describedBy = invalid ? `${ERROR_ID} ${HINT_ID}` : HINT_ID;

  return (
    <section className="space-y-5">
      <CheckoutSectionHeader
        title={t("purchaseOrder")}
        action={
          saving && (
            <span className="flex items-center gap-1.5 text-sm font-light text-muted-foreground">
              <Loader2
                aria-hidden="true"
                className="h-3 w-3 animate-spin motion-reduce:animate-none"
              />
              {tc("saving")}
            </span>
          )
        }
      />

      {invalid && (
        <div
          id={ERROR_ID}
          className="border border-destructive bg-muted px-4 py-3"
        >
          {errors.map((error, index) => (
            <p key={index} className="text-body font-light text-destructive">
              {error}
            </p>
          ))}
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor={FIELD_ID}>
          {required ? t("poNumberRequiredLabel") : t("poNumberOptionalLabel")}
        </Label>
        <Input
          id={FIELD_ID}
          name="po_number"
          autoComplete="off"
          spellCheck={false}
          required={required}
          disabled={processing}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          value={poNumber}
          onChange={(e) => setPoNumber(e.target.value)}
          onBlur={save}
          placeholder={t("poNumberPlaceholder")}
          className={checkoutFieldClassName}
        />
        <p id={HINT_ID} className="text-sm font-light text-muted-foreground">
          {required
            ? cart.company_name
              ? t("poNumberRequiredByCompany", { company: cart.company_name })
              : t("poNumberRequiredHint")
            : t("poNumberOptionalHint")}
        </p>
      </div>
    </section>
  );
}
