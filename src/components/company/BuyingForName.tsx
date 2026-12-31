import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/**
 * The one company the customer buys for, where there is nothing to choose. Not
 * a Client Component of its own, so on most pages it downloads nothing.
 */
export function BuyingForName({
  name,
  variant,
}: {
  name: string;
  /** `header`: one line in the bar above the header. `menu`: a block. */
  variant: "header" | "menu";
}) {
  const t = useTranslations("buyingFor");
  const inHeader = variant === "header";

  return (
    <p
      className={cn(
        "font-light",
        inHeader ? "flex max-w-56 items-center gap-2 text-sm" : "space-y-2",
      )}
    >
      <span
        className={cn(
          "shrink-0 text-sm text-muted-foreground",
          !inHeader && "block",
        )}
      >
        {t("title")}
      </span>{" "}
      {/* Cut off by CSS alone, so assistive technology reads all of it. */}
      <span
        title={inHeader ? name : undefined}
        className={
          inHeader ? "min-w-0 truncate" : "block text-body wrap-anywhere"
        }
      >
        {name}
      </span>
    </p>
  );
}
