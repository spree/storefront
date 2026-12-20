---
"@spree/storefront": minor
---

Added checkout, payment, addresses and purchase. `@spree/storefront/checkout` exports the checkout's Store API calls (`getCheckoutCart`, `getCompletedOrder`, `updateAddresses`, `updatePoNumber`, `updateMarket`, `selectDeliveryRate`, `getOrderFields`, `updateOrderFields`, `completeOrder` and the express checkout steps), the order field helpers, and pure rules over the cart such as `missingRequirements`, `requirementsForStep`, `canPlaceOrder` and `requirementMessages`. `@spree/storefront/payment` exports payment sessions, direct payments, `confirmPaymentAndComplete`, saved cards and payment source helpers; `@spree/storefront/addresses` the customer's address book and form helpers; and `@spree/storefront/purchase` `toPurchase` and `summaryLines`.
