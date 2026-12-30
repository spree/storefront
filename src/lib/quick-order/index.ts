// What quick order and "Order again" decide about SKUs, pasted lists and
// variants. Pure functions with no React, Next.js or requests.

/** Where a buyer opens quick order, without the prefix. */
export const QUICK_ORDER_PATH = "/account/quick-order";

export {
  matchSku,
  type SkuMatch,
  suggestVariants,
  toVariantSuggestion,
  type VariantSuggestion,
  variantSuggestions,
} from "./match";
export {
  MAX_QUICK_ORDER_ROWS,
  type PastedList,
  type PastedRow,
  parsePastedList,
  parseQuantity,
} from "./paste";
export {
  planReorder,
  type ReorderItem,
  type SkippedReorderItem,
} from "./reorder";
