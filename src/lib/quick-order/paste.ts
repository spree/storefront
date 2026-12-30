/** How many rows one quick order holds: each new SKU costs Spree a search. */
export const MAX_QUICK_ORDER_ROWS = 100;

const MAX_QUANTITY = 999_999;

export interface PastedRow {
  sku: string;
  /** As written; `parseQuantity` says whether it is one. */
  quantity: string;
}

export interface PastedList {
  rows: PastedRow[];
  /** How many rows did not fit. */
  dropped: number;
}

/** A whole number of at least one, or null. Never rounds or guesses. */
export function parseQuantity(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const quantity = Number(trimmed);
  return quantity >= 1 && quantity <= MAX_QUANTITY ? quantity : null;
}

function unquote(cell: string): string {
  const trimmed = cell.trim();
  return /^".*"$/.test(trimmed)
    ? trimmed.slice(1, -1).replaceAll('""', '"').trim()
    : trimmed;
}

/**
 * Splits a line into its cells: at tabs, which a spreadsheet copies, else at
 * semicolons or commas, else before a number at the end of the line.
 */
function cells(line: string): string[] {
  for (const separator of ["\t", ";", ","]) {
    if (line.includes(separator)) return line.split(separator).map(unquote);
  }
  const spaced = /^(\S.*?)\s+(\d+)$/.exec(line.trim());
  return spaced ? [spaced[1], spaced[2]] : [unquote(line)];
}

/** "SKU, Quantity" in any language: two cells without a single digit. */
function isHeader([sku, quantity]: string[]): boolean {
  return !!sku && !!quantity && !/\d/.test(sku) && !/\d/.test(quantity);
}

/**
 * Reads a pasted list of SKU and quantity. A row without a quantity asks for
 * one. A quantity that isn't a number is kept as written, so the row can show
 * what is wrong with it instead of disappearing.
 */
export function parsePastedList(
  text: string,
  limit = MAX_QUICK_ORDER_ROWS,
): PastedList {
  const lines = text
    .split(/\r\n|\r|\n/)
    .filter((line) => line.trim())
    .map(cells);
  if (lines.length > 1 && isHeader(lines[0])) lines.shift();

  const rows = lines
    .map(([sku = "", quantity = ""]) => ({ sku, quantity: quantity || "1" }))
    .filter((row) => row.sku);
  return {
    rows: rows.slice(0, limit),
    dropped: Math.max(0, rows.length - limit),
  };
}
