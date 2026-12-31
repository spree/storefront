"use client";

import { useTranslations } from "next-intl";
import {
  type FormEvent,
  type SyntheticEvent,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import {
  AccountMessage,
  AccountSurface,
  accountIconButtonClassName,
} from "@/components/account/AccountUi";
import { QuantityRuleText } from "@/components/cart/QuantityRuleNote";
import { Button } from "@/components/ui/button";
import {
  CheckCircle2,
  CircleAlert,
  Loader2,
  Plus,
  Trash2,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCart } from "@/contexts/CartContext";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import {
  lookUpSkus,
  type SkuLookup,
  searchVariants,
} from "@/lib/data/quick-order";
import { orderableBreaks } from "@/lib/price-breaks";
import {
  isQuantityAllowed,
  quantityAtLeast,
  quantityAtMost,
  quantityInCart,
  quantityRule,
} from "@/lib/quantity-rules";
import {
  MAX_QUICK_ORDER_ROWS,
  parsePastedList,
  parseQuantity,
  type VariantSuggestion,
} from "@/lib/quick-order";
import { SkuCombobox } from "./SkuCombobox";

interface Row {
  id: number;
  sku: string;
  /** As typed or pasted, so a wrong one stays there to be corrected. */
  quantity: string;
  /** What the SKU names, once it was picked or looked up. */
  variant?: VariantSuggestion;
  problem?: string;
}

const EMPTY_ROWS = 3;

const isEmpty = (row: Row) => !row.sku.trim();

/** Whether a lookup answered for the row. An SKU not found is an answer too. */
const isLookedUp = (row: Row) => Boolean(row.variant || row.problem);

const withoutLookups = (rows: Row[]) =>
  rows.map((row) =>
    isLookedUp(row) ? { ...row, variant: undefined, problem: undefined } : row,
  );

function selectText(event: SyntheticEvent<HTMLInputElement>) {
  event.currentTarget.select();
}

/**
 * Rows of SKU and quantity, typed or pasted from a spreadsheet, added to the
 * cart together. Rows that were added leave the form. The others stay, each
 * with its reason, so sending again never orders anything twice.
 */
export function QuickOrderForm({
  companyId,
}: {
  /** The company the catalog is read for; null without one. */
  companyId: string | null;
}) {
  const t = useTranslations("quickOrder");
  const tb = useTranslations("priceBreaks");
  const formatMoney = useFormatMoney();
  const { cart, addItems } = useCart();
  const nextId = useRef(EMPTY_ROWS);
  /** The company the rows' variants are for. */
  const buyerRef = useRef(companyId);
  /** The rows carry another company's terms, and have to be looked up again. */
  const isOutdatedRef = useRef(false);
  const quantityInputs = useRef(new Map<number, HTMLInputElement>());
  const [rows, setRows] = useState<Row[]>(() =>
    Array.from({ length: EMPTY_ROWS }, (_, id) => newRow(id)),
  );
  const [pasted, setPasted] = useState("");
  const [dropped, setDropped] = useState(0);
  const [busy, setBusy] = useState<"checking" | "adding" | null>(null);
  const [outcome, setOutcome] = useState<{
    added: number;
    failed: number;
  } | null>(null);

  /** The variant's price breaks on one line: "24+ $18.00 · 48+ $16.00". */
  const breaksOf = (variant: VariantSuggestion | undefined) =>
    orderableBreaks(variant?.price_breaks, quantityRule(variant))
      .map((step) =>
        tb("inline", {
          quantity: step.min_quantity,
          price: formatMoney(step.amount, step.currency, { unitPrice: true }),
        }),
      )
      .join(" · ");

  const updateRow = (id: number, patch: Partial<Row>) => {
    setOutcome(null);
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  };

  const lookupProblem = (lookup: SkuLookup): string | undefined => {
    if (!lookup.found) return t(`problems.${lookup.reason}`);
    return lookup.variant.purchasable ? undefined : t("problems.unavailable");
  };

  /** Fills in the variants of rows that have none yet. */
  const resolve = async (list: Row[]): Promise<Row[]> => {
    const buyer = buyerRef.current;
    const unresolved = list.filter((row) => !isEmpty(row) && !row.variant);
    if (unresolved.length === 0) return list;
    const lookups = await lookUpSkus(unresolved.map((row) => row.sku)).catch(
      () => null,
    );
    // Another company was chosen meanwhile, with terms of its own.
    if (buyerRef.current !== buyer) {
      isOutdatedRef.current = false;
      return resolve(withoutLookups(list));
    }
    const byRow = new Map(
      unresolved.map((row, index): [number, SkuLookup] => [
        row.id,
        lookups?.[index] ?? { found: false, reason: "failed" },
      ]),
    );
    return list.map((row) => {
      const lookup = byRow.get(row.id);
      if (!lookup) return row;
      return {
        ...row,
        variant: lookup.found ? lookup.variant : undefined,
        problem: lookupProblem(lookup),
      };
    });
  };

  /** Shows what a typed SKU names once the buyer leaves its field. */
  const resolveRow = async (row: Row) => {
    if (isEmpty(row) || row.variant || row.problem) return;
    const [resolved] = await resolve([row]);
    // The buyer may have typed on, picked a product or sent the form since.
    setRows((current) =>
      current.map((now) =>
        now.id === row.id && now.sku === row.sku && !now.variant
          ? { ...now, variant: resolved.variant, problem: resolved.problem }
          : now,
      ),
    );
  };

  /** How many of a variant the rows ask for together. */
  const askedFor = (variantId: string, list: Row[]) =>
    list
      .filter((row) => row.variant?.variantId === variantId)
      .reduce((sum, row) => sum + (parseQuantity(row.quantity) ?? 0), 0);

  /** What keeps a row out of the cart, before Spree is asked to add it. */
  const rowProblem = (row: Row, list: Row[]): string | undefined => {
    if (!row.variant) return row.problem;
    if (!row.variant.purchasable) return t("problems.unavailable");
    if (parseQuantity(row.quantity) === null) return t("problems.quantity");

    // Spree judges the variant's total: its other rows and the cart count.
    const { variantId } = row.variant;
    const asked = askedFor(variantId, list);
    const rule = quantityRule(row.variant);
    const held = quantityInCart(cart?.items, variantId);
    if (isQuantityAllowed(rule, asked, held)) return undefined;
    // What this row alone could ask for, with the other rows as they are.
    const own = parseQuantity(row.quantity) ?? 0;
    const besides = held + asked - own;
    const lower = quantityAtMost(rule, own, besides);
    const higher = quantityAtLeast(rule, own, besides);
    return lower === null
      ? t("problems.orderAtLeast", { quantity: higher, held })
      : t("problems.orderEither", { lower, higher, held });
  };

  // The company changes outside this form: when one is chosen in the header, the
  // cart turns out to be for one, or Spree refuses it. What the rows found
  // carries the terms of the company before, so they are looked up again.
  const followBuyer = useEffectEvent(async () => {
    if (buyerRef.current !== companyId) isOutdatedRef.current = true;
    buyerRef.current = companyId;
    // A list being checked notices the change itself (`resolve`). One being
    // added is looked up once that is done.
    if (busy || !isOutdatedRef.current) return;
    isOutdatedRef.current = false;
    if (!rows.some(isLookedUp)) return;
    setRows(withoutLookups);
    const resolved = await resolve(withoutLookups(rows));
    setRows((current) => {
      const isAnswered = (now: Row) =>
        !now.variant &&
        resolved.some(({ id, sku }) => id === now.id && sku === now.sku);
      const merged = current.map((now) => {
        const row = resolved.find(({ id }) => id === now.id);
        return row && isAnswered(now)
          ? { ...now, variant: row.variant, problem: row.problem }
          : now;
      });
      // Quantities can have been changed meanwhile, so the current ones count.
      return merged.map((row, index) =>
        isAnswered(current[index])
          ? { ...row, problem: rowProblem(row, merged) }
          : row,
      );
    });
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when it changes
  useEffect(() => void followBuyer(), [companyId, busy]);

  const handlePaste = async () => {
    const list = parsePastedList(pasted, MAX_QUICK_ORDER_ROWS);
    if (list.rows.length === 0) return;

    const kept = rows.filter((row) => !isEmpty(row));
    const room = MAX_QUICK_ORDER_ROWS - kept.length;
    const added = list.rows
      .slice(0, room)
      .map((row) => ({ ...newRow(nextId.current++), ...row }));
    const next = [...kept, ...added];
    setRows(next);
    setPasted("");
    setDropped(list.dropped + Math.max(0, list.rows.length - room));
    setOutcome(null);
    setBusy("checking");
    const resolved = await resolve(next);
    setRows(
      resolved.map((row) => ({ ...row, problem: rowProblem(row, resolved) })),
    );
    setBusy(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || rows.every(isEmpty)) return;

    setBusy("adding");
    setOutcome(null);
    setDropped(0);
    const filled = await resolve(rows.filter((row) => !isEmpty(row)));
    const checked = filled.map((row) => ({
      ...row,
      problem: rowProblem(row, filled),
    }));
    const ready = checked.flatMap(({ problem, variant, quantity }) => {
      const parsed = parseQuantity(quantity);
      return !problem && variant && parsed !== null
        ? [{ variantId: variant.variantId, quantity: parsed }]
        : [];
    });
    const refused = ready.length > 0 ? await addItems(ready) : [];

    const left = checked.flatMap((row): Row[] => {
      if (row.problem) return [row];
      if (!refused) return [{ ...row, problem: t("problems.notAdded") }];
      const refusal = refused.find(
        ({ variantId }) => variantId === row.variant?.variantId,
      );
      if (!refusal) return [];
      return [
        {
          ...row,
          problem:
            refusal.message ||
            t(
              refusal.reason === "not_offered"
                ? "problems.notOffered"
                : "problems.notAdded",
            ),
        },
      ];
    });
    setRows(
      left.length > 0
        ? left
        : Array.from({ length: EMPTY_ROWS }, () => newRow(nextId.current++)),
    );
    setOutcome({ added: checked.length - left.length, failed: left.length });
    setBusy(null);
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} noValidate>
        <AccountSurface className="p-0 sm:p-0">
          <div className="grid grid-cols-[minmax(0,1fr)_6rem_1.5rem] gap-3 border-b border-border bg-muted px-5 py-3 text-[0.8125rem] leading-4 font-normal uppercase text-muted-foreground sm:grid-cols-[minmax(0,1fr)_7rem_1.5rem] sm:px-8">
            <span>{t("sku")}</span>
            <span>{t("quantity")}</span>
          </div>

          <ul className="divide-y divide-border">
            {rows.map((row, index) => {
              const problemId = row.problem
                ? `quick-order-problem-${row.id}`
                : undefined;
              // Once the SKU names something on sale, what is left is how many.
              const isAboutQuantity = !!row.variant?.purchasable;
              const breaks = breaksOf(row.variant);
              return (
                <li key={row.id} className="px-5 py-3 sm:px-8">
                  <div className="grid grid-cols-[minmax(0,1fr)_6rem_1.5rem] items-start gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_1.5rem]">
                    <SkuCombobox
                      search={searchVariants}
                      catalog={companyId}
                      value={row.sku}
                      disabled={busy !== null}
                      errorId={isAboutQuantity ? undefined : problemId}
                      onValueChange={(sku) =>
                        updateRow(row.id, {
                          sku,
                          variant: undefined,
                          problem: undefined,
                        })
                      }
                      onResolve={() => resolveRow(row)}
                      onSelect={(variant) => {
                        // The new quantity has to be in the field before focus
                        // selects it, or typing would add digits to it.
                        flushSync(() =>
                          updateRow(row.id, {
                            sku: variant.sku,
                            variant,
                            problem: variant.purchasable
                              ? undefined
                              : t("problems.unavailable"),
                            quantity:
                              row.quantity === "1"
                                ? String(
                                    quantityAtLeast(
                                      quantityRule(variant),
                                      1,
                                      quantityInCart(
                                        cart?.items,
                                        variant.variantId,
                                      ) +
                                        askedFor(
                                          variant.variantId,
                                          rows.filter(
                                            ({ id }) => id !== row.id,
                                          ),
                                        ),
                                    ),
                                  )
                                : row.quantity,
                          }),
                        );
                        quantityInputs.current.get(row.id)?.focus();
                      }}
                      caption={
                        row.variant &&
                        [
                          row.variant.productName,
                          row.variant.optionsText,
                          row.variant.displayPrice,
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      }
                      ariaLabel={t("skuOfRow", { row: index + 1 })}
                    />
                    <Input
                      ref={(input) => {
                        if (input) quantityInputs.current.set(row.id, input);
                        else quantityInputs.current.delete(row.id);
                      }}
                      inputMode="numeric"
                      autoComplete="off"
                      value={row.quantity}
                      disabled={busy !== null}
                      onFocus={selectText}
                      onChange={(event) =>
                        updateRow(row.id, {
                          quantity: event.target.value,
                          // The SKU's own problem stays until it changes.
                          problem: row.variant?.purchasable
                            ? undefined
                            : row.problem,
                        })
                      }
                      aria-label={t("quantityOfRow", { row: index + 1 })}
                      aria-invalid={
                        isAboutQuantity && problemId ? true : undefined
                      }
                      aria-describedby={problemId}
                    />
                    <div className="flex h-11 items-center justify-center">
                      <button
                        type="button"
                        onClick={() => {
                          setOutcome(null);
                          setRows((current) =>
                            current.filter(({ id }) => id !== row.id),
                          );
                        }}
                        aria-label={t("removeRow", { row: index + 1 })}
                        disabled={rows.length === 1 || busy !== null}
                        className={accountIconButtonClassName}
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <QuantityRuleText
                    rule={quantityRule(row.variant)}
                    className="mt-1 text-sm font-light text-muted-foreground"
                  />
                  {breaks && (
                    <p className="mt-1 text-sm font-light text-muted-foreground">
                      {breaks}
                    </p>
                  )}
                  {row.problem && (
                    <p
                      id={problemId}
                      className="mt-2 flex items-start gap-1.5 text-sm font-light text-destructive"
                    >
                      <CircleAlert
                        aria-hidden="true"
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      />
                      {row.problem}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border px-5 py-4 sm:px-8">
            <Button
              type="button"
              variant="outline"
              disabled={rows.length >= MAX_QUICK_ORDER_ROWS || busy !== null}
              onClick={() =>
                setRows((current) => [...current, newRow(nextId.current++)])
              }
            >
              <Plus aria-hidden="true" />
              {t("addRow")}
            </Button>
            <Button
              type="submit"
              disabled={busy !== null || rows.every(isEmpty)}
            >
              {busy && (
                <Loader2
                  aria-hidden="true"
                  className="animate-spin motion-reduce:animate-none"
                />
              )}
              {busy ? t(busy) : t("addAll")}
            </Button>
          </div>
        </AccountSurface>
      </form>

      <div role="status" className="space-y-3 empty:hidden">
        {outcome && outcome.added > 0 && (
          <AccountMessage tone="success">
            <CheckCircle2
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            <p>{t("rowsAdded", { count: outcome.added })}</p>
          </AccountMessage>
        )}
        {outcome && outcome.failed > 0 && (
          <AccountMessage tone="error">
            <CircleAlert
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            <p>{t("rowsLeft", { count: outcome.failed })}</p>
          </AccountMessage>
        )}
        {dropped > 0 && (
          <AccountMessage tone="error">
            <p>
              {t("rowsDropped", { count: dropped, max: MAX_QUICK_ORDER_ROWS })}
            </p>
          </AccountMessage>
        )}
      </div>

      <AccountSurface>
        <Label htmlFor="quick-order-list">{t("pasteLabel")}</Label>
        <p
          id="quick-order-list-hint"
          className="mt-2 mb-3 text-body font-light text-muted-foreground"
        >
          {t("pasteHint", { max: MAX_QUICK_ORDER_ROWS })}
        </p>
        <Textarea
          id="quick-order-list"
          aria-describedby="quick-order-list-hint"
          value={pasted}
          disabled={busy !== null}
          onChange={(event) => setPasted(event.target.value)}
          placeholder={"SKU-1001\t24\nSKU-1002\t6"}
          className="max-h-80 font-mono"
        />
        <Button
          type="button"
          variant="outline"
          className="mt-4"
          disabled={busy !== null || !pasted.trim()}
          onClick={handlePaste}
        >
          {t("addToList")}
        </Button>
      </AccountSurface>
    </div>
  );
}

function newRow(id: number): Row {
  return { id, sku: "", quantity: "1" };
}
