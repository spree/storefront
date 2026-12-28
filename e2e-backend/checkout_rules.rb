# A rule of the store's own about an order field, for e2e/order-fields.spec.ts.
# It leaves alone the checkouts that give no day. `message:` is what the
# published Spree takes; from 6.2 on, a `code:` with a translation replaces it.
Rails.application.config.after_initialize do
  Spree::Checkout::Registry.add_requirement(
    step: :delivery,
    field: 'e2e.preferred_day',
    message: 'Choose a day from 2030 on',
    applicable: ->(cart) { cart.has_custom_field?('e2e.preferred_day') },
    satisfied: ->(cart) { cart.get_custom_field('e2e.preferred_day').value.to_date.year >= 2030 }
  )
end
