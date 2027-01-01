/**
 * The shape of each EU VAT number after its country prefix, as the EU's VIES
 * service publishes them. Greece uses EL, and XI is Northern Ireland, which
 * still trades goods under EU VAT rules.
 */
const EU_VAT_FORMATS: Record<string, RegExp> = {
  AT: /^U\d{8}$/,
  BE: /^[01]\d{9}$/,
  BG: /^\d{9,10}$/,
  CY: /^\d{8}[A-Z]$/,
  CZ: /^\d{8,10}$/,
  DE: /^\d{9}$/,
  DK: /^\d{8}$/,
  EE: /^\d{9}$/,
  EL: /^\d{9}$/,
  ES: /^[A-Z0-9]\d{7}[A-Z0-9]$/,
  FI: /^\d{8}$/,
  FR: /^[A-HJ-NP-Z0-9]{2}\d{9}$/,
  HR: /^\d{11}$/,
  HU: /^\d{8}$/,
  IE: /^(\d{7}[A-W][A-I]?|\d[A-Z+*]\d{5}[A-W])$/,
  IT: /^\d{11}$/,
  LT: /^(\d{9}|\d{12})$/,
  LU: /^\d{8}$/,
  LV: /^\d{11}$/,
  MT: /^\d{8}$/,
  NL: /^\d{9}B\d{2}$/,
  PL: /^\d{10}$/,
  PT: /^\d{9}$/,
  RO: /^[1-9]\d{1,9}$/,
  SE: /^\d{10}01$/,
  SI: /^\d{8}$/,
  SK: /^\d{10}$/,
  XI: /^(\d{9}|\d{12}|GD\d{3}|HA\d{3})$/,
};

/** Whether companies in this country have an EU VAT number. */
export function isEuVatCountry(countryCode: string): boolean {
  return (
    countryCode === "GR" ||
    (countryCode !== "EL" &&
      countryCode !== "XI" &&
      countryCode in EU_VAT_FORMATS)
  );
}

/** The number without the spaces, dots and dashes people type into it, in capitals. */
export function normalizeTaxId(value: string): string {
  return value.replace(/[\s.-]/g, "").toUpperCase();
}

/**
 * False only for a number that starts with an EU country prefix and doesn't
 * have that country's VAT format, which is almost always a typo. Any other
 * number, such as a Polish NIP typed without its prefix or a UK or US one, is
 * left to the merchant: the field takes any VAT or tax number.
 *
 * This checks the format, not the register: a well-formed number can still
 * belong to no one.
 */
export function isPlausibleTaxId(value: string): boolean {
  const number = normalizeTaxId(value);
  const format = EU_VAT_FORMATS[number.slice(0, 2)];
  return format ? format.test(number.slice(2)) : true;
}
