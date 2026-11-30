# Variants beyond the base template

Each variant keeps the core invariants: the server derives availability and price, locks before checking, and uses one transaction, snapshot columns and a smoke test that proves no double-booking.

## Day rentals and multi-night stays (bikes, kayaks, campsites)

Config only, for bookings within one calendar day's grid: `slotMinutes: 1440`, all `hours` = `['00:00','24:00']`, `minSlots/maxSlots` in days, `capacity` = units in stock.

Ranges longer than one day don't fit `daySlots(date)`, which generates one day's grid. Change booking creation to generate the grid across the requested range:

- Replace the per-day `daySlots` call in `POST /bookings` with a range version: `generate_series(start_date::date + '00:00'::time AT TIME ZONE tz, (start_date + n days) … , '1 day')`, with the same `remaining` subquery.
- The availability endpoint can stay per-day. The UI picks a start date plus a number of days and checks the following days' availability (fetch each, or add `GET /resources/:id/availability?from=&to=`).
- Show "Pick-up / Return" wording instead of times (`formatDay`).

## Services with different durations (salon, clinic visit types)

Add a `services` table: `id, name, duration_slots int, price numeric, resource_category text` (which resources can perform it).

- Booking input becomes `{ serviceId, resourceId | 'any', start }`. `slots` = `service.duration_slots` (server-side), and the price comes from the service, so the client doesn't choose a length.
- "Any stylist": in the transaction, lock all candidate resources `ORDER BY id FOR UPDATE` (consistent order avoids deadlocks), then pick the first with a free run.
- Snapshot `service_name` and `unit_price` on the booking.
- UI: Home lists services; the detail page picks a person (or "any") and a time.

## Staff with their own hours

Move `hours` from `DOMAIN` onto each resource (jsonb, same shape), falling back to `DOMAIN.hours` when it's null. Read it inside `daySlots`. Add a `closures` table (`resource_id, starts_at, ends_at, reason`) and subtract it in the `remaining` subquery to block holidays and breaks.

## Catalog + cart + orders (the ShopEase shape)

When the user wants a shop rather than bookings, use the blueprint directly: `C:\Claude\Projects\eCommerce`. Copy it, then rename and re-seed. Key pieces:

- `products` (`stock`, `initial_stock`), `orders` (shipping, payment last4 and totals as jsonb), `order_items` (`line_no`, snapshot `name`/`unit_price`, UNIQUE(order_id, product_id)).
- `POST /api/orders` takes `{items:[{id,qty}], shipping, payment:{last4}, promoCode}`, merges duplicate lines, locks products `ORDER BY id FOR UPDATE`, checks stock, decrements with `jsonb_to_recordset`, and inserts the order and lines. Items come back via `json_agg` in `ORDER_SELECT`.
- Cart and wishlist live in localStorage contexts. Checkout redirects to the cart when the cart is empty, but not right after placing an order (a `placed` ref).
- Apply the same fixes the booking template has: a `_dev` database, the smoke script (adapt it: parallel orders for the last unit in stock, exactly one succeeds, then restore stock), `EXPOSE_IP_DEBUG`, and `pool.on('error')`.

## Real accounts later

Keep `X-Customer-Id` as the ownership key. When adding auth (e.g. a hosted provider), map the provider's user id to the customer id and migrate the anonymous browser's rows on first sign-in (`UPDATE bookings SET customer_id = $user WHERE customer_id = $anon`).

## Admin view

The template has none. The minimum safe version: `/api/admin/*` behind a shared secret header from an env var (`ADMIN_TOKEN`, compared with `crypto.timingSafeEqual`) and its own rate limiter, listing bookings by day and allowing cancellation without the cutoff. Never ship it without the token check.
