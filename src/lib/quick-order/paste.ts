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
  // "TEE-1,1,000" is a thousand and not one: kept whole, so the row asks for
  // the quantity again instead of ordering a single item.
  const grouped = /^([^,;\t]+),\s*(\d{1,3}(?:,\d{3})+)$/.exec(line.trim());
  if (grouped) return [unquote(grouped[1]), grouped[2]];

  for (const separator of ["\t", ";", ","]) {
    if (line.includes(separator)) return line.split(separator).map(unquote);
  }
  const spaced = /^(\S.*?)\s+(\d+)$/.exec(line.trim());
  return spaced ? [spaced[1], spaced[2]] : [unquote(line)];
}

/** What a quantity column is called, in the languages of the storefront. */
const QUANTITY_HEADERS =
  /^(qty|quantity|menge|anzahl|stück|cant|cantidad|qté|quantité|aantal|hoeveelheid|ilość|liczba)\.?$/i;

/**
 * Whether a line names the columns. Only a known name counts: a row with a
 * wrong quantity has to stay, so the buyer sees it.
 */
function isHeader([, quantity = ""]: string[]): boolean {
  return QUANTITY_HEADERS.test(quantity.normalize("NFC"));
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
