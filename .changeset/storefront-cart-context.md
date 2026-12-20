---
"@spree/storefront": minor
---

Added the request context and the cart. `@spree/storefront/context` exports `StorefrontContext`, the request a package function serves (client, surface, locale and country, cart id and guest token, customer JWT, buyer IP), and `CartTokenChange`, which a function returns instead of storing tokens. `@spree/storefront/cart` exports `getCart`, `createCart`, `getOrCreateCart`, `requireCartId`, `addItem`, `updateItem`, `removeItem`, `associateCart`, `applyCode`, `removeDiscountCode` and `removeGiftCard`.
