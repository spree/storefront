---
"@spree/storefront": minor
---

Added the request context and the cart. `@spree/storefront/context` exports `StorefrontContext`, the request a package function serves (client, surface, locale and country, cart id and guest token, customer JWT, buyer IP), and `CartTokenChange`, which a function returns instead of storing tokens, and `cartTokensOf`, which reads the change an error carries when a cart was created before the call failed. `@spree/storefront/cart` exports `getCart`, `createCart`, `getOrCreateCart`, `requireCartId`, `addItem`, `updateItem`, `removeItem`, `associateCart`, `applyCode`, `removeDiscountCode` and `removeGiftCard`.
