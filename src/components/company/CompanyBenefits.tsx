import { useTranslations } from "next-intl";
import { useId } from "react";
import { ListPlus, Package, Tag, Users } from "@/components/ui/icons";

const BENEFITS = [
  { key: "pricing", Icon: Tag },
  { key: "quickOrder", Icon: ListPlus },
  { key: "team", Icon: Users },
  { key: "orders", Icon: Package },
] as const;

/** What a buyer gets for registering their company. */
export function CompanyBenefits() {
  const t = useTranslations("company.benefits");
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className="bg-muted p-5 sm:p-6">
      <h2 id={titleId} className="text-body font-normal text-foreground">
        {t("title")}
      </h2>
      <ul className="mt-5 grid gap-5 sm:grid-cols-2">
        {BENEFITS.map(({ key, Icon }) => (
          <li key={key} className="flex gap-3">
            <Icon
              aria-hidden="true"
              className="mt-0.5 h-5 w-5 shrink-0 text-foreground"
            />
            <div className="min-w-0 text-sm">
              <p className="font-normal text-foreground">{t(`${key}.title`)}</p>
              <p className="mt-1 font-light text-muted-foreground">
                {t(`${key}.description`)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
