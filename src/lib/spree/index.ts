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
  getClientForSurface,
  getConfig,
  getWholesaleChannelCode,
  getWholesaleClient,
  initSpreeNext,
  isMarketplaceEnabled,
  isWholesaleEnabled,
} from "./config";
// Cookie management
export {
  CART_MISMATCH_MESSAGE,
  canPersistCookies,
  clearAccessToken,
  clearAllCartCookies,
  clearCartCookies,
  clearCompanyDraft,
  clearRefreshToken,
  getAccessToken,
  getBlockedCompanies,
  getCartId,
  getCartOptions,
  getCartToken,
  getCompanyDraft,
  getLiveAccessToken,
  getRefreshToken,
  hasCompanyDraft,
  holdsAnotherCart,
  isPoisonedDtcCartId,
  keepReplacedCart,
  requireCartId,
  setAccessToken,
  setBlockedCompanies,
  setCartCookies,
  setCompanyDraft,
  setRefreshToken,
} from "./cookies";
export { decodeJwtExp, isJwtExpired } from "./jwt";
// Locale resolution (reads country/locale from cookies)
export { getLocaleOptions } from "./locale";
// Surface (DTC vs wholesale sales context)
export {
  cacheTagSuffix,
  cartCookieBaseName,
  DEFAULT_SURFACE,
  SURFACES,
  type Surface,
} from "./surface";
export type { SpreeNextConfig, SpreeNextOptions } from "./types";
