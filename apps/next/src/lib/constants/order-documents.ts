/**
 * The largest order document the storefront accepts. Spree takes up to 10 MB,
 * but the file goes through a Server Action, and Vercel caps a function's
 * request body at 4.5 MB, form included.
 */
export const MAX_ORDER_DOCUMENT_BYTES = 4 * 1024 * 1024;
