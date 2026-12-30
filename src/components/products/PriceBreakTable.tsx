import type { PriceBreak } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { reachedBreak } from "@/lib/price-breaks";
import { cn } from "@/lib/utils";

interface PriceBreakTableProps {
  /** From `orderableBreaks`. */
  breaks: PriceBreak[];
  /** The quantity about to be added. */
  quantity: number;
  /** Units on the cart line it will join. */
  alreadyOnLine: number;
  className?: string;
}

/**
 * What one unit costs at larger quantities, with the row marked that the cart
 * will charge. Renders nothing without breaks.
 */
export function PriceBreakTable({
  breaks,
  quantity,
  alreadyOnLine,
  className,
}: PriceBreakTableProps) {
  const t = useTranslations("priceBreaks");
  const formatMoney = useFormatMoney();
  if (breaks.length === 0) return null;

  const reached = reachedBreak(breaks, quantity + alreadyOnLine);

  return (
    <div className={cn("text-body font-light text-foreground", className)}>
      <table className="w-full border-y border-border">
        <caption className="sr-only">{t("title")}</caption>
        <tbody className="divide-y divide-border">
          {breaks.map((step) => (
            <tr
              key={step.min_quantity}
              aria-current={step === reached ? "true" : undefined}
              className="aria-[current]:bg-muted aria-[current]:font-normal"
            >
              <th
                scope="row"
                className="px-3 py-2 text-left [font-weight:inherit]"
              >
                {t("from", { quantity: step.min_quantity })}
              </th>
              <td className="px-3 py-2 text-right tabular-nums">
                {t("each", {
                  price: formatMoney(step.amount, step.currency, {
                    unitPrice: true,
                  }),
                })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* Otherwise the marked row wouldn't match the quantity shown. */}
      {reached !== reachedBreak(breaks, quantity) && (
        <p className="mt-2 text-sm text-muted-foreground">
          {t("inCart", { count: alreadyOnLine })}
        </p>
      )}
    </div>
  );
}
