// Configuration

// Auth helpers (token refresh, cookie-based auth)
export {
  clearAuthCookies,
  ensureFreshSession,
  getAuthOptions,
  isAuthError,
  renewSession,
  type SessionState,
  withAuthRefresh,
} from "./auth-helpers";
// JWT helpers (expiry inspection, no signature verification)
export { getBuyerIp, getBuyerIpOptions } from "./buyer-ip";
export {
  getClient,
  getConfig,
  initSpreeNext,
  isMarketplaceEnabled,
} from "./config";
// Cookie management
export {
  CART_MISMATCH_MESSAGE,
  canPersistCookies,
  clearAccessToken,
  clearAllCartCookies,
  clearCartCookies,
  clearRefreshToken,
  getAccessToken,
  getBlockedCompanies,
  getCartId,
  getCartOptions,
  getCartToken,
  getLiveAccessToken,
  getRefreshToken,
  holdsAnotherCart,
  keepReplacedCart,
  requireCartId,
  setAccessToken,
  setBlockedCompanies,
  setCartCookies,
  setRefreshToken,
} from "./cookies";
export { decodeJwtExp, isJwtExpired } from "./jwt";
// Locale resolution (reads country/locale from cookies)
export { getLocaleOptions } from "./locale";
export type { SpreeNextConfig, SpreeNextOptions } from "./types";
