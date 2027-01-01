#!/usr/bin/env bash
# Bootstrap the E2E Spree backend using @spree/cli.
#
# Steps:
#   1. `spree seed` — seed the default store, roles, countries.
#   2. `spree sample-data` — load sample products, categories, images.
#   3. add a product that has both color and size options.
#   4. mint a publishable API key bound to a public channel, and capture
#      its pk_… token.
#
# Idempotent: the CLI's seed/sample-data tasks are no-ops on already-seeded
# databases, and the API key step reuses a correctly-bound "E2E" key when one
# already exists.
#
# Output: writes `.env.e2e` at the repo root with SPREE_API_URL +
# SPREE_PUBLISHABLE_KEY for the storefront to consume, and the Stripe
# publishable key the gateway was given (empty without Stripe), which tells
# the specs whether to run the Stripe checkouts. The storefront itself reads
# the Stripe key from the payment method Spree sends.

set -euo pipefail

readonly REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
readonly BACKEND_DIR="$REPO_ROOT/e2e-backend"
readonly ENV_FILE="$REPO_ROOT/.env.e2e"
readonly SPREE_URL="http://localhost:4000"

# Stripe test-mode API keys. Both must come from the SAME Stripe sandbox
# account — a mismatched pair makes Stripe.js fail to confirm the
# PaymentIntent during checkout. Stripe no longer publishes a working
# sample pair (the old docs sk_test_… key is expired), so use keys from
# your own Stripe sandbox:
#
#   export STRIPE_PUBLISHABLE_KEY=pk_test_…
#   export STRIPE_SECRET_KEY=sk_test_…
#   pnpm run e2e:up
#
# The secret key is never committed: GitHub's push protection flags any
# sk_test_ literal as a secret regardless of provenance. In CI,
# STRIPE_SECRET_KEY is a repository secret and STRIPE_PUBLISHABLE_KEY a
# repository variable, both injected via the workflow env (see
# .github/workflows/ci.yml).
#
# Without either key the backend is still bootstrapped, just with no Stripe
# gateway: runs that get no secrets (forks, Dependabot) then run every spec
# but the Stripe-paid checkouts, which skip themselves (see e2e/support.ts).
STRIPE_CONFIGURED=true
if [[ -z "${STRIPE_PUBLISHABLE_KEY:-}" && -z "${STRIPE_SECRET_KEY:-}" ]]; then
  STRIPE_CONFIGURED=false
  echo "warning: STRIPE_PUBLISHABLE_KEY and STRIPE_SECRET_KEY are not set —" >&2
  echo "         skipping the Stripe gateway; Stripe checkout specs will skip." >&2
elif [[ -z "${STRIPE_PUBLISHABLE_KEY:-}" || -z "${STRIPE_SECRET_KEY:-}" ]]; then
  echo "STRIPE_PUBLISHABLE_KEY and STRIPE_SECRET_KEY must both be set (or neither)." >&2
  echo "Use a pk_test_…/sk_test_… pair from your own Stripe sandbox." >&2
  echo "See script header for details." >&2
  exit 1
fi

# Full-shape checks (not just prefix): a stray quote, space, or other
# copy-paste artifact would otherwise flow into .env.e2e and break parsing.
if [[ "$STRIPE_CONFIGURED" == true && ! "$STRIPE_PUBLISHABLE_KEY" =~ ^pk_test_[A-Za-z0-9_]+$ ]]; then
  echo "STRIPE_PUBLISHABLE_KEY must be a test-mode key (pk_test_…)." >&2
  echo "Got: ${STRIPE_PUBLISHABLE_KEY:0:8}…" >&2
  exit 1
fi

if [[ "$STRIPE_CONFIGURED" == true && ! "$STRIPE_SECRET_KEY" =~ ^sk_test_[A-Za-z0-9_]+$ ]]; then
  echo "STRIPE_SECRET_KEY must be a test-mode key (sk_test_…)." >&2
  echo "Got: ${STRIPE_SECRET_KEY:0:8}…" >&2
  exit 1
fi

# @spree/cli looks for docker-compose.yml in the cwd, so all CLI calls
# happen from the backend dir.
cd "$BACKEND_DIR"

# Both callers (`pnpm run e2e:up` and CI) already gate on the compose
# healthcheck via `up -d --wait`; this guard only covers running the
# script standalone against a still-booting stack.
echo "==> Waiting for Spree to accept HTTP requests at $SPREE_URL/up"
if ! curl -fsS --retry 60 --retry-delay 2 --retry-all-errors "$SPREE_URL/up" >/dev/null 2>&1; then
  echo "Spree never came up. Check 'docker compose -f $BACKEND_DIR/docker-compose.yml logs web'." >&2
  exit 1
fi

echo "==> Seeding default Spree data (spree seed)"
npx @spree/cli seed

echo "==> Loading sample products and categories (spree sample-data)"
npx @spree/cli sample-data

# The official Spree image bundles the Stripe integration (spree_stripe), so
# SpreeStripe::Gateway is available — but no gateway row is seeded, since that
# carries account-specific API keys. We create one with a `bin/rails runner`
# snippet that writes the row directly with the E2E test keys — version-agnostic,
# so it works whichever Spree image is pinned. The script is idempotent:
# re-running matches the existing row by name (where(...).first_or_initialize)
# and reapplies the same attributes.
# The keys reach Ruby via the container environment (-e pass-through from
# this script's env) rather than heredoc interpolation, so the Ruby source
# never embeds them — the heredoc delimiter is quoted on purpose.
if [[ "$STRIPE_CONFIGURED" == true ]]; then
  echo "==> Configuring Stripe payment gateway on the default store"
  docker compose exec -T -e STRIPE_PUBLISHABLE_KEY -e STRIPE_SECRET_KEY web bin/rails runner - <<'RUBY'
store = Spree::Store.default
gateway = Spree::PaymentMethod.where(type: 'SpreeStripe::Gateway', name: 'E2E Stripe', store: store).first_or_initialize
gateway.assign_attributes(
  active: true,
  display_on: 'both',
  auto_capture: true,
  store: store,
  preferences: {
    publishable_key: ENV.fetch('STRIPE_PUBLISHABLE_KEY'),
    secret_key: ENV.fetch('STRIPE_SECRET_KEY')
  }
)
# validate: false skips SpreeStripe's validate_secret_key hook — a live
# Stripe API roundtrip at save time. The key still gets exercised for real
# when checkout creates a PaymentIntent.
gateway.save!(validate: false)
puts "OK: gateway #{gateway.id} (#{gateway.name})"
RUBY
fi

# The sample catalog's products vary by color only and are all in stock at
# full price, so the product page tests for picking a color and a size, a
# discounted variant and a sold-out one need a product of their own.
echo "==> Creating a product with color and size options"
docker compose exec -T web bin/rails runner - <<'RUBY'
store = Spree::Store.default
color = Spree::OptionType.for_store(store).find_by!(name: 'color')
size = Spree::OptionType.for_store(store).find_or_create_by!(name: 'size') do |option_type|
  option_type.label = 'Size'
  option_type.kind = 'buttons'
end
colors = { 'black' => ['Black', '#000000'], 'red' => ['Red', '#cc0000'] }.to_h do |name, (label, code)|
  [name, color.option_values.find_or_create_by!(name: name) { |ov| ov.label = label; ov.color_code = code }]
end
sizes = %w[S M L].each_with_index.to_h do |label, index|
  [label, size.option_values.find_or_create_by!(name: label.downcase) { |ov| ov.label = label; ov.position = index + 1 }]
end

product = store.products.find_or_initialize_by(slug: 'e2e-two-option-tee')
product.assign_attributes(name: 'E2E Two-Option Tee', status: 'active', description: 'A product with color and size options.')
product.save!
product.option_types = [color, size]
location = Spree::StockLocation.order_default.first

# Black in S, M and L, red in S and M only. Red M is on sale and black L is
# sold out.
[
  ['black', 'S'], ['black', 'M'], ['black', 'L', { stock: 0 }],
  ['red', 'S'], ['red', 'M', { price: 15, compare_at: 25 }]
].each do |color_name, size_label, overrides = {}|
  sku = "E2E-TEE-#{color_name}-#{size_label}".upcase
  variant = product.variants.find_or_initialize_by(sku: sku)
  variant.option_values = [colors.fetch(color_name), sizes.fetch(size_label)]
  variant.set_price('USD', overrides.fetch(:price, 20), overrides[:compare_at])
  variant.save!
  stock_item = variant.stock_items.find_or_create_by!(stock_location: location)
  stock_item.update!(backorderable: false)
  stock_item.set_count_on_hand(overrides.fetch(:stock, 100))
end
# Saving the product creates a variant without options; the page would open on it.
product.variants.reject { |variant| variant.option_values.any? }.each(&:destroy!)
store.channels.each { |channel| product.product_publications.find_or_create_by!(channel: channel) }

# Two images, for the specs on a card's hover image and the image zoom: the
# sample catalog loads none here. Plain PNGs of one colour each, written
# without an image library.
require 'zlib'
png = lambda do |rgb, width = 800, height = 1000|
  chunk = ->(type, data) { [data.bytesize].pack('N') + type + data + [Zlib.crc32(type + data)].pack('N') }
  row = "\x00".b + (rgb.pack('C3') * width)
  "\x89PNG\r\n\x1a\n".b +
    chunk.call('IHDR', [width, height, 8, 2, 0, 0, 0].pack('N2C5')) +
    chunk.call('IDAT', Zlib::Deflate.deflate(row * height)) +
    chunk.call('IEND', '')
end
[['e2e-tee-front.png', [32, 32, 32]], ['e2e-tee-back.png', [200, 60, 60]]].each_with_index do |(filename, rgb), index|
  next if product.media.joins(attachment_attachment: :blob).where(active_storage_blobs: { filename: filename }).exists?

  media = product.media.new(alt: "E2E Two-Option Tee #{index + 1}", position: index + 1)
  media.attachment.attach(io: StringIO.new(png.call(rgb)), filename: filename, content_type: 'image/png')
  media.save!
end
puts "OK: #{product.slug} (#{product.variants.count} variants, #{product.media.count} images)"

# Color is assigned but no variant has a color: the page shows a Size picker
# and no Color.
product = store.products.find_or_initialize_by(slug: 'e2e-size-only-tee')
product.assign_attributes(name: 'E2E Size-Only Tee', status: 'active', description: 'A product with a color option no variant uses.')
product.save!
product.option_types = [color, size]
%w[S M].each do |size_label|
  variant = product.variants.find_or_initialize_by(sku: "E2E-SIZE-ONLY-#{size_label}")
  variant.option_values = [sizes.fetch(size_label)]
  variant.set_price('USD', 20)
  variant.save!
  stock_item = variant.stock_items.find_or_create_by!(stock_location: location)
  stock_item.update!(backorderable: false)
  stock_item.set_count_on_hand(100)
end
product.variants.reject { |variant| variant.option_values.any? }.each(&:destroy!)
store.channels.each { |channel| product.product_publications.find_or_create_by!(channel: channel) }
puts "OK: #{product.slug} (#{product.variants.count} variants)"

# Order minimums and multiples: S is sold from 48 in steps of 24, M freely.
product = store.products.find_or_initialize_by(slug: 'e2e-case-pack-tee')
product.assign_attributes(name: 'E2E Case-Pack Tee', status: 'active', description: 'A product with an order minimum and multiple.')
product.save!
product.option_types = [size]
{ 'S' => [48, 24], 'M' => [nil, nil] }.each do |size_label, (minimum, multiple)|
  variant = product.variants.find_or_initialize_by(sku: "E2E-CASE-PACK-#{size_label}")
  variant.option_values = [sizes.fetch(size_label)]
  variant.assign_attributes(minimum_order_quantity: minimum, order_multiple: multiple)
  variant.set_price('USD', 20)
  variant.save!
  stock_item = variant.stock_items.find_or_create_by!(stock_location: location)
  stock_item.update!(backorderable: false)
  stock_item.set_count_on_hand(1000)
end
product.variants.reject { |variant| variant.option_values.any? }.each(&:destroy!)
store.channels.each { |channel| product.product_publications.find_or_create_by!(channel: channel) }
puts "OK: #{product.slug} (#{product.variants.count} variants)"

# An order minimum: the customers of one group must order for at least $100. The
# catalog lists no products, so they still see the whole store.
customer = store.customers.find_or_initialize_by(email: 'e2e-order-minimum@example.com')
customer.assign_attributes(password: 'spree123!', password_confirmation: 'spree123!', first_name: 'Mina', last_name: 'Minimum')
customer.save!
group = store.customer_groups.find_or_create_by!(name: 'E2E Order Minimum')
group.customer_group_users.find_or_create_by!(customer: customer)
catalog = store.catalogs.find_or_create_by!(name: 'E2E Order Minimum')
catalog.update!(active: true)
catalog.catalog_assignments.find_or_create_by!(assignable: group)
catalog.order_minimums.find_or_initialize_by(currency: 'USD').update!(amount: 100)
puts "OK: order minimum for #{customer.email}"
RUBY

# A basket holding goods from more than one seller completes into an order
# group — one order per seller — and the order-placed page has to render the
# whole group, on arrival and after a reload. That needs a second seller next
# to the operator: an approved seller with its own warehouse and product, and a
# first-party product to pair it with. Both are single-variant so the tests
# can add them straight from their product pages.
#
# The operator's "Standard" method is shared with sellers because sample data
# seeds no seller-owned delivery method — without one, the seller's package
# gets no rate and checkout stops at "cannot be delivered".
echo "==> Creating a marketplace seller and products for split checkouts"
docker compose exec -T web bin/rails runner - <<'RUBY'
store = Spree::Store.default
default_location = Spree::StockLocation.order_default.first

seller = store.sellers.find_or_initialize_by(slug: 'e2e-seller')
seller.assign_attributes(name: 'E2E Seller', status: 'approved', terms_accepted_at: seller.terms_accepted_at || Time.current)
seller.about = 'Mugs made for split-checkout tests.'
seller.save!
# The seller profile lists the seller's own policies.
seller.policies.find_or_create_by!(name: 'E2E Seller Returns') do |policy|
  policy.body = 'Return unused mugs within 30 days.'
end
# The storefront footer lists every policy the store publishes, not a fixed set.
store.policies.find_or_create_by!(name: 'E2E Store Notice') do |policy|
  policy.body = 'A store policy published for the footer tests.'
end

warehouse = Spree::StockLocation.find_or_initialize_by(name: 'E2E Seller Warehouse')
warehouse.assign_attributes(
  seller: seller, store: store, active: true,
  address1: default_location.address1, city: default_location.city, zipcode: default_location.zipcode,
  country_id: default_location.country_id, state_id: default_location.state_id
)
warehouse.save!

Spree::DeliveryMethod.first_party.find_by!(name: 'Standard').update!(available_to_sellers: true)

[
  ['e2e-first-party-mug', 'E2E First-Party Mug', nil, default_location],
  ['e2e-seller-mug', 'E2E Seller Mug', seller, warehouse]
].each do |slug, name, owner, location|
  product = store.products.find_or_initialize_by(slug: slug)
  product.assign_attributes(name: name, status: 'active', seller: owner, description: "#{name}, for split-checkout tests.")
  product.save!
  variant = product.default_variant
  variant.set_price('USD', 12)
  variant.save!
  stock_item = variant.stock_items.find_or_create_by!(stock_location: location)
  stock_item.update!(backorderable: false)
  stock_item.set_count_on_hand(1000)
  store.channels.each { |channel| product.product_publications.find_or_create_by!(channel: channel) }
  puts "OK: #{product.slug} (seller: #{owner&.name || 'first party'})"
end
RUBY

# A checkout link opens under the default country, whichever market its cart is
# for, so its spec needs a market next to the default one. It sells in USD,
# the currency every product here has a price in.
echo "==> Creating a second market"
docker compose exec -T web bin/rails runner - <<'RUBY'
store = Spree::Store.default
market = Spree::Market.for_country('NZ', store: store) || store.markets.new(name: 'E2E New Zealand')
market.update!(currency: 'USD', default_locale: 'en', country_codes: ['NZ']) if market.new_record?
puts "OK: #{market.name} (#{market.country_codes.join(', ')})"
RUBY

# Optional, so every other checkout spec can leave them empty.
echo "==> Creating the order fields checkout asks for"
docker compose exec -T web bin/rails runner - <<'RUBY'
store = Spree::Store.default
[['preferred_day', 'Preferred day', 'date'], ['call_at', 'Call me at', 'date_time']].each do |key, label, type|
  definition = Spree::CustomFieldDefinition.find_or_initialize_by(store: store, resource_type: 'Spree::Order', namespace: 'e2e', key: key)
  definition.assign_attributes(label: label, storefront_visible: true, storefront_writable: true)
  definition.field_type = type if definition.new_record?
  definition.save!
  puts "OK: #{definition.label}"
end
RUBY

# Optional too, so every other spec can sign up without them.
echo "==> Creating the customer fields registration and the profile ask for"
docker compose exec -T web bin/rails runner - <<'RUBY'
store = Spree::Store.default
[
  ['member_code', 'Member code', 'short_text', { regex: '[A-Z]{3}[0-9]{3}' }],
  ['birthday', 'Birthday', 'date', {}]
].each do |key, label, type, validations|
  definition = Spree::CustomFieldDefinition.find_or_initialize_by(store: store, resource_type: Spree.customer_class.name, namespace: 'e2e', key: key)
  definition.assign_attributes(label: label, storefront_visible: true, storefront_writable: true, validations: validations)
  definition.field_type = type if definition.new_record?
  definition.save!
  puts "OK: #{definition.label}"
end
RUBY

# Created via `bin/rails runner` rather than `spree api-key create`, because the
# key must be bound to a channel and the CLI has no --channel flag. Sample data
# seeds three channels ("Online Store", "Wholesale", "Point of Sale"), and a key
# with no channel cannot resolve one — every Store API read is then gated by
# StorefrontGating and answers 401 (surfacing to the client as 404). Binding to
# a channel whose storefront access is "public" is what makes guest reads work.
#
# The channel is immutable after creation ("Channel cannot be changed after the
# key is created"), so an existing E2E key bound to the wrong channel is revoked
# and replaced rather than updated.
# A placed company order can't be made through checkout without Stripe, so
# the paperwork spec gets one written directly, built the way Spree's own
# factories build a completed order. Each run resets what the spec adds: the
# invoice request and the buyer's uploads (Spree allows 20 per order).
echo "==> Creating a customer with a placed order, a receipt, a document and a gift card"
docker compose exec -T web bin/rails runner - <<'RUBY'
store = Spree::Store.default
email = 'e2e-paperwork@example.com'
customer = Spree.customer_class.find_or_initialize_by(email: email)
customer.assign_attributes(password: 'spree123!', password_confirmation: 'spree123!', first_name: 'Paula', last_name: 'Paperwork')
customer.save!

order = store.orders.find_by(number: 'R-E2E-PAPERWORK')
if order.nil?
  address = Spree::Address.create!(
    first_name: 'Paula', last_name: 'Paperwork', address1: '7 Ledger Lane', city: 'New York',
    postal_code: '10001', phone: '555-555-0199', country_code: 'US', state_code: 'NY', owner: customer
  )
  order = Spree::Order.create!(
    store: store, customer: customer, email: email, currency: 'USD', locale: 'en',
    number: 'R-E2E-PAPERWORK', bill_address: address, ship_address: address
  )
  variant = store.products.find_by!(slug: 'e2e-first-party-mug').default_variant
  Spree::LineItem.create!(order: order, variant: variant, quantity: 1, price: 12, currency: 'USD')
  order.line_items.reload
  order.recalculate_totals!
  order.update_columns(completed_at: Time.current, status: 'placed')
end

# Bought for a company: only a business is offered the document upload.
company = Spree::Company.find_or_create_by!(store: store, name: 'E2E Paperwork Co') { |c| c.kind = 'company' }
order.update_columns(company_id: company.id) unless order.company_id == company.id

order.invoice_requests.destroy_all
order.invoices.where(kind: 'invoice').find_each(&:destroy!)
order.order_documents.where(uploaded_by_customer: true).destroy_all

pdf = "%PDF-1.4\n%e2e\n%%EOF\n"
issuer = Spree::Invoice.issuer_for(order) ||
         Spree::BusinessEntity.find_by(store: store) ||
         Spree::BusinessEntity.create!(store: store, name: 'E2E Trading Inc')
unless order.invoices.exists?(kind: 'receipt')
  receipt = Spree::Invoice.new(
    order: order, store: store, issuer: issuer, kind: 'receipt', source: 'uploaded',
    number: 'E2E-RCPT-1', issued_on: Date.current, currency: 'USD', total: order.total
  )
  receipt.file.attach(io: StringIO.new(pdf), filename: 'E2E-RCPT-1.pdf', content_type: 'application/pdf')
  receipt.save!
end
unless order.order_documents.exists?(label: 'E2E Packing slip')
  document = Spree::OrderDocument.new(order: order, store: store, label: 'E2E Packing slip', customer_visible: true)
  document.file.attach(io: StringIO.new(pdf), filename: 'packing-slip.pdf', content_type: 'application/pdf')
  document.save!
end

# A partly used gift card: Spree sets this status when an order spends part of
# a card, and the balance can be spent on later orders.
gift_card = Spree::GiftCard.find_or_initialize_by(store: store, code: 'e2epartlyused')
gift_card.update!(
  customer: customer, currency: 'USD', amount: 50, amount_used: 20, amount_authorized: 0,
  status: 'partially_redeemed', redeemed_at: nil, expires_at: nil
)
puts "OK: #{order.number} (#{order.invoices.count} invoices, #{order.order_documents.count} documents, gift card #{gift_card.display_code})"
RUBY

# The company area needs company roles, which Spree has from 6.2. An older image
# gets no company, and the company spec skips itself.
echo "==> Creating a company with members, a division, orders and invitations"
company_output=$(docker compose exec -T web bin/rails runner - <<'RUBY'
unless Spree::Company.method_defined?(:buyer_role)
  puts 'SKIPPED: this Spree has no company roles'
  exit
end

store = Spree::Store.default
person = lambda do |email, first_name, last_name|
  customer = store.customers.find_or_initialize_by(email: email)
  customer.assign_attributes(password: 'spree123!', password_confirmation: 'spree123!', first_name: first_name, last_name: last_name)
  customer.save!
  customer
end
node = lambda do |name, kind, parent = nil|
  Spree::Company.find_or_create_by!(store: store, name: name) { |company| company.assign_attributes(kind: kind, parent: parent) }
end

admin = person.call('e2e-company-admin@example.com', 'Ada', 'Admin')
buyer = person.call('e2e-company-buyer@example.com', 'Ben', 'Buyer')
company = node.call('E2E Acme', 'company')
division = node.call('E2E Acme North', 'division', company)
company.memberships.find_or_initialize_by(customer: admin).update!(role: company.admin_role)
company.memberships.find_or_initialize_by(customer: buyer).update!(role: company.buyer_role)
company.memberships.where.not(customer: [admin, buyer]).find_each(&:destroy!)
company.addresses.find_each(&:destroy!)

# One order placed by the admin for the division, one by the buyer for the
# company, written directly because a checkout can't be paid without Stripe.
variant = store.products.find_by!(slug: 'e2e-first-party-mug').default_variant
[[admin, division, 'R-E2E-COMPANY-1'], [buyer, company, 'R-E2E-COMPANY-2']].each do |customer, bought_for, number|
  next if store.orders.exists?(number: number)

  address = Spree::Address.create!(
    first_name: customer.first_name, last_name: customer.last_name, address1: '14 Dock Road', city: 'New York',
    postal_code: '10001', phone: '555-555-0100', country_code: 'US', state_code: 'NY'
  )
  order = Spree::Order.create!(
    store: store, customer: customer, email: customer.email, currency: 'USD', locale: 'en',
    number: number, bill_address: address, ship_address: address
  )
  Spree::LineItem.create!(order: order, variant: variant, quantity: 1, price: 12, currency: 'USD')
  order.line_items.reload
  order.recalculate_totals!
  order.update_columns(completed_at: Time.current, status: 'placed', company_id: bought_for.id)
end

# A file the merchant shared on the buyer's order, which an admin reads through
# the company.
buyer_order = store.orders.find_by!(number: 'R-E2E-COMPANY-2')
unless buyer_order.order_documents.exists?(label: 'E2E Delivery note')
  note = Spree::OrderDocument.new(order: buyer_order, store: store, label: 'E2E Delivery note', customer_visible: true)
  note.file.attach(io: StringIO.new("%PDF-1.4\n%e2e\n%%EOF\n"), filename: 'delivery-note.pdf', content_type: 'application/pdf')
  note.save!
end

# The token travels only in the invitation email, which nothing sends here, so
# it is fixed. Accepting spends an invitation: one for each time Playwright
# may try the spec, made again on every run.
company.invitations.destroy_all
3.times do |attempt|
  email = "e2e-company-invitee-#{attempt}@example.com"
  store.customers.find_by(email: email)&.destroy!
  company.invitations.create!(email: email, role: company.buyer_role, token: "e2e-company-invitation-#{attempt}")
end

# A buyer in two companies, who chooses which one a cart is for. Each company
# has an address of its own, so a spec can tell whose are offered.
chooser = person.call('e2e-company-chooser@example.com', 'Cleo', 'Chooser')
bakery = node.call('E2E Bakery', 'company')
cafe = node.call('E2E Cafe', 'company')
[[bakery, '1 Oven Street'], [cafe, '2 Espresso Lane']].each do |bought_for, street|
  bought_for.memberships.find_or_initialize_by(customer: chooser).update!(role: bought_for.buyer_role)
  next if bought_for.addresses.exists?(address1: street)

  bought_for.addresses.create!(
    first_name: 'Goods', last_name: 'Entrance', address1: street, city: 'New York',
    postal_code: '10001', phone: '555-555-0100', country_code: 'US', state_code: 'NY'
  )
end

# A buyer with one company and nothing to choose.
single = person.call('e2e-company-single@example.com', 'Sol', 'Single')
cafe.memberships.find_or_initialize_by(customer: single).update!(role: cafe.buyer_role)
puts "OK: #{company.name} (#{company.memberships.count} members, #{company.invitations.count} invitations)"
RUBY
)
printf '%s\n' "$company_output"
company_roles=false
if printf '%s\n' "$company_output" | grep -q '^OK: E2E Acme'; then
  company_roles=true
fi

# Price breaks for the buyers of E2E Acme: a unit costs $20, $18 from 24 and $16
# from 48. S is sold in any quantity, M from 36. Spree sends the breaks from
# 6.2; on an older image their spec skips itself. The catalog lists no products,
# so the company still sees the whole store.
echo "==> Creating price breaks for a company"
price_breaks_output=$(docker compose exec -T web bin/rails runner - <<'RUBY'
unless defined?(Spree::PriceBreak)
  puts 'SKIPPED: this Spree does not send price breaks'
  exit
end

store = Spree::Store.default
size = Spree::OptionType.for_store(store).find_by!(name: 'size')
location = Spree::StockLocation.order_default.first

product = store.products.find_or_initialize_by(slug: 'e2e-price-break-tee')
product.assign_attributes(name: 'E2E Price-Break Tee', status: 'active', description: 'A product that costs a company less in larger quantities.')
product.save!
product.option_types = [size]
{ 'S' => nil, 'M' => 36 }.each do |size_label, minimum|
  variant = product.variants.find_or_initialize_by(sku: "E2E-PRICE-BREAK-#{size_label}")
  variant.option_values = [size.option_values.find_by!(name: size_label.downcase)]
  variant.minimum_order_quantity = minimum
  variant.set_price('USD', 20)
  variant.save!
  stock_item = variant.stock_items.find_or_create_by!(stock_location: location)
  stock_item.update!(backorderable: false)
  stock_item.set_count_on_hand(1000)
end
product.variants.reject { |variant| variant.option_values.any? }.each(&:destroy!)
store.channels.each { |channel| product.product_publications.find_or_create_by!(channel: channel) }

company = Spree::Company.find_by!(store: store, name: 'E2E Acme')
catalog = store.catalogs.find_or_create_by!(name: 'E2E Acme')
catalog.update!(active: true)
catalog.catalog_assignments.find_or_create_by!(assignable: company)
price_list = Spree::PriceList.find_or_create_by!(store: store, catalog: catalog, name: 'E2E Acme') { |list| list.status = 'active' }
product.variants.reload.each do |variant|
  { 24 => 18, 48 => 16 }.each do |min_quantity, amount|
    Spree::Price.find_or_initialize_by(variant: variant, currency: 'USD', price_list: price_list, min_quantity: min_quantity).update!(amount: amount)
  end
end
puts "OK: price breaks for #{company.name} (#{product.slug})"
RUBY
)
printf '%s\n' "$price_breaks_output"
price_breaks=false
if printf '%s\n' "$price_breaks_output" | grep -q '^OK: price breaks'; then
  price_breaks=true
fi

# What a company pays shows while browsing only where the Store API takes the
# company a request is for. On an older image that spec skips itself. E2E Bakery
# pays $15 for a tray that costs $20, $13 from 24, and orders at least 6. Its
# catalog lists no products, so it still sees the whole store.
echo "==> Creating prices for one of a buyer's companies"
browse_output=$(docker compose exec -T web bin/rails runner - <<'RUBY'
unless Spree::Current.respond_to?(:buy_for)
  puts 'SKIPPED: this Spree does not take a company with a catalog read'
  exit
end

store = Spree::Store.default
product = store.products.find_or_initialize_by(slug: 'e2e-bakery-tray')
product.assign_attributes(name: 'E2E Bakery Tray', status: 'active', description: 'A product that costs one company less.')
product.save!
variant = product.default_variant
variant.sku = 'E2E-BAKERY-TRAY'
variant.set_price('USD', 20)
variant.save!
stock_item = variant.stock_items.find_or_create_by!(stock_location: Spree::StockLocation.order_default.first)
stock_item.update!(backorderable: false)
stock_item.set_count_on_hand(1000)
store.channels.each { |channel| product.product_publications.find_or_create_by!(channel: channel) }

company = Spree::Company.find_by!(store: store, name: 'E2E Bakery')
catalog = store.catalogs.find_or_create_by!(name: 'E2E Bakery')
catalog.update!(active: true)
catalog.catalog_assignments.find_or_create_by!(assignable: company)
catalog.quantity_rules.find_or_initialize_by(variant: variant).update!(minimum_order_quantity: 6)
price_list = Spree::PriceList.find_or_create_by!(store: store, catalog: catalog, name: 'E2E Bakery') { |list| list.status = 'active' }
{ 1 => 15, 24 => 13 }.each do |min_quantity, amount|
  Spree::Price.find_or_initialize_by(variant: variant, currency: 'USD', price_list: price_list, min_quantity: min_quantity).update!(amount: amount)
end

# A customer of its own: the buyer in buying-for.spec.ts has a cart too.
browser = store.customers.find_or_initialize_by(email: 'e2e-company-browser@example.com')
browser.assign_attributes(password: 'spree123!', password_confirmation: 'spree123!', first_name: 'Bea', last_name: 'Browser')
browser.save!
[company, Spree::Company.find_by!(store: store, name: 'E2E Cafe')].each do |bought_for|
  bought_for.memberships.find_or_initialize_by(customer: browser).update!(role: bought_for.buyer_role)
end
puts "OK: prices for #{company.name} (#{product.slug})"
RUBY
)
printf '%s\n' "$browse_output"
browse_as_company=false
if printf '%s\n' "$browse_output" | grep -q '^OK: prices for'; then
  browse_as_company=true
fi

# Customers register companies themselves only where the store lets them, a
# setting Spree has from 6.2. An older image leaves it, and the spec skips itself.
echo "==> Letting customers register companies"
registration_output=$(docker compose exec -T web bin/rails runner - <<'RUBY'
store = Spree::Store.default
unless store.respond_to?(:preferred_company_registration=)
  puts 'SKIPPED: this Spree has no company registration setting'
  exit
end

store.update!(preferred_company_registration: true, preferred_auto_approve_companies: false)
definition = Spree::CustomFieldDefinition.find_or_initialize_by(store: store, resource_type: 'Spree::Company', namespace: 'e2e', key: 'industry')
definition.assign_attributes(label: 'Industry', storefront_visible: true, storefront_writable: true, validations: { required: true })
definition.field_type = 'short_text' if definition.new_record?
definition.save!
puts "OK: company registration (#{definition.label})"
RUBY
)
printf '%s\n' "$registration_output"
company_registration=false
if printf '%s\n' "$registration_output" | grep -q '^OK: company registration'; then
  company_registration=true
fi

# Members keep their company's tax details in the Store API from 6.2. An older
# image has no such pages to fill, and the spec skips itself. One company for
# each time Playwright may try the spec, emptied on every run.
echo "==> Creating companies with tax details to fill in"
company_tax_output=$(docker compose exec -T web bin/rails runner - <<'RUBY'
unless Spree::TaxExemptionCertificate.column_names.include?('submitted_by_customer')
  puts 'SKIPPED: this Spree takes no tax details from members'
  exit
end

store = Spree::Store.default
store.tax_exemption_reasons.active.exists? || raise('The store has no tax exemption reason')
3.times do |attempt|
  customer = store.customers.find_or_initialize_by(email: "e2e-company-tax-#{attempt}@example.com")
  customer.assign_attributes(password: 'spree123!', password_confirmation: 'spree123!', first_name: 'Tess', last_name: 'Taxed')
  customer.save!
  company = Spree::Company.find_or_create_by!(store: store, name: "E2E Taxed #{attempt}") { |record| record.kind = 'company' }
  company.memberships.find_or_initialize_by(customer: customer).update!(role: company.admin_role)
  company.tax_identifiers.destroy_all
  company.tax_exemption_certificates.destroy_all
end
puts 'OK: company tax details'
RUBY
)
printf '%s\n' "$company_tax_output"
company_tax=false
if printf '%s\n' "$company_tax_output" | grep -q '^OK: company tax details'; then
  company_tax=true
fi

# A store that requires sign-in lets guests read the policies and the fields a
# sign-up asks for from 6.2. On an older image that spec skips itself.
echo "==> Checking for sign-up in stores that require sign-in"
closed_sign_up_output=$(docker compose exec -T web bin/rails runner - <<'RUBY'
unless Spree::CustomFieldDefinition.respond_to?(:asked_at_sign_up)
  puts 'SKIPPED: this Spree keeps the sign-up fields from guests'
  exit
end

# The policies the sign-up forms link to and ask shoppers to accept.
terms = Spree::Store.default.policies.find_or_create_by!(name: 'Terms of Service')
terms.update!(body: 'E2E terms of service.') if terms.body.blank?
puts 'OK: sign-up in stores that require sign-in'
RUBY
)
printf '%s\n' "$closed_sign_up_output"
closed_sign_up=false
if printf '%s\n' "$closed_sign_up_output" | grep -q '^OK: sign-up'; then
  closed_sign_up=true
fi

# The cart looks up order minimums by variant id, which Spree does from 6.2. On
# an older image the cart half of the spec skips itself.
echo "==> Checking for products by id"
quantity_rules_output=$(docker compose exec -T web bin/rails runner - <<'RUBY'
controller = Spree::Api::V3::Store::ProductsController
supported = controller.method_defined?(:requested_ids) || controller.private_method_defined?(:requested_ids)
puts supported ? 'OK: products by id' : 'SKIPPED: this Spree does not look up products by id'
RUBY
)
printf '%s\n' "$quantity_rules_output"
cart_quantity_rules=false
if printf '%s\n' "$quantity_rules_output" | grep -q '^OK: products by id'; then
  cart_quantity_rules=true
fi

# The storefront shows sellers where the store says so, which Spree has a
# setting for from 6.2. On an older image the seller specs skip themselves.
echo "==> Turning on the seller pages"
seller_pages_output=$(docker compose exec -T web bin/rails runner - <<'RUBY'
store = Spree::Store.default
if store.has_preference?(:seller_pages)
  store.update!(preferred_seller_pages: true)
  puts 'OK: seller pages'
else
  puts 'SKIPPED: this Spree has no setting for seller pages'
end
RUBY
)
printf '%s\n' "$seller_pages_output"
seller_pages=false
if printf '%s\n' "$seller_pages_output" | grep -q '^OK: seller pages'; then
  seller_pages=true
fi

echo "==> Creating publishable API key bound to a public channel"
api_key_output=$(docker compose exec -T web bin/rails runner - <<'RUBY'
store = Spree::Store.default
channel = store.channels.detect { |c| c.resolved_storefront_access == 'public' }
raise 'No public channel found on the default store.' if channel.nil?

existing = Spree::ApiKey.active.publishable.find_by(store: store, name: 'E2E')
existing.update!(revoked_at: Time.current) if existing && existing.channel_id != channel.id

key = Spree::ApiKey.active.publishable.find_by(store: store, name: 'E2E', channel: channel)
key ||= Spree::ApiKey.create!(store: store, name: 'E2E', key_type: 'publishable', channel: channel)

puts key.token
RUBY
)

publishable_key=$(printf '%s\n' "$api_key_output" | grep -oE 'pk_[A-Za-z0-9_-]+' | head -n 1)
if [[ -z "$publishable_key" ]]; then
  echo "Could not create a publishable API key:" >&2
  printf '%s\n' "$api_key_output" >&2
  exit 1
fi

cat >"$ENV_FILE" <<EOF
# Generated by scripts/e2e/bootstrap-spree.sh — DO NOT EDIT
SPREE_API_URL=$SPREE_URL
SPREE_PUBLISHABLE_KEY=$publishable_key
STRIPE_PUBLISHABLE_KEY=${STRIPE_PUBLISHABLE_KEY:-}
E2E_COMPANY_ROLES=$company_roles
E2E_COMPANY_REGISTRATION=$company_registration
E2E_CART_QUANTITY_RULES=$cart_quantity_rules
E2E_PRICE_BREAKS=$price_breaks
E2E_COMPANY_TAX=$company_tax
E2E_BROWSE_AS_COMPANY=$browse_as_company
E2E_CLOSED_SIGN_UP=$closed_sign_up
E2E_SELLER_PAGES=$seller_pages
# Made-up accounts, so the cookie banner has something to ask about. The specs
# start with everything refused, and consent.spec.ts intercepts both vendors.
GTM_ID=GTM-E2ETEST
KLAVIYO_COMPANY_ID=E2ETST
EOF

echo
echo "==> Done. Wrote $ENV_FILE"
echo "    SPREE_API_URL=$SPREE_URL"
echo "    SPREE_PUBLISHABLE_KEY=${publishable_key:0:12}…"
