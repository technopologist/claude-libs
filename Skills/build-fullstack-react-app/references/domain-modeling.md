# Mapping a domain onto the template

The template models **resources** (things that can be booked) and **bookings** (a resource for a run of consecutive slots on one venue-local day). Most booking domains fit by changing configuration and seed data only.

| Domain | resource | booking noun | slotMinutes | min–max slots | capacity | notes |
|---|---|---|---|---|---|---|
| Tennis / pickleball courts | court | booking | 60 (or 30) | 1–3 | 1; a block of N courts = N | floodlit evenings → later closing |
| Meeting rooms | room | reservation | 30 | 1–16 | 1 | weekdays only: `hours[0] = hours[6] = null` |
| Doctor / clinic | doctor (or clinician) | appointment | 15–30 | 1–2 | 1 | `requirePhone: true`, `requirePayment: false`, longer `minLeadMinutes`; avoid storing health details in `notes` |
| Salon / barber | stylist or chair | appointment | 15 | 2–8 | 1 | per-service durations → see variants.md "services" |
| Equipment rental (bikes, kayaks) | item type | rental | 1440, hours `['00:00','24:00']` | 1–7 | stock count (e.g. 6) | whole days; see variants.md "day rentals" |
| Studio / practice room | studio | session | 60 | 1–4 | 1 | |
| Tutors / coaches | tutor | lesson | 60 | 1–2 | 1 | |
| Campsites | pitch | stay | 1440 | 1–14 | 1 | multi-night → variants.md "day rentals" |
| Classes (yoga, spin) | class | spot | 60 | 1–1 | class size | capacity = seats per class |

## Decisions that change the data model (ask the user)

1. **Booking unit.** Fixed time slots (the template), or whole days or nights (`slotMinutes: 1440`). Arbitrary start times aren't supported: availability is always a grid of slots, which keeps the overlap check simple and the UI clear.
2. **Capacity.** One booking at a time per resource, or N interchangeable units. The template handles both: it counts overlapping confirmed bookings per slot against `capacity`.
3. **Who or what is chosen.** If customers choose a *service* (haircut 45 min, colour 120 min) and optionally a *person*, that's the "services" variant.
4. **Payment.** Demo card (last4) or none. Real payments are a separate project (Stripe Checkout with a webhook that confirms the booking).

## Things that are pure configuration

Wording, emoji, palette, hours, time zone, slot length, min/max, horizon, lead time, cancellation cutoff, phone requirement, tax, fee, promo codes, seed resources, and categories (free text on each resource).

## Adding a field to resources or bookings

1. `server/db.js`: add it to `CREATE TABLE`, **and** `ALTER TABLE … ADD COLUMN IF NOT EXISTS …` for databases that already exist.
2. Add it to `RESOURCE_COLUMNS` or `BOOKING_SELECT` (camelCase alias, `::float8` for numeric).
3. Validate it in `parseBookingInput` if clients send it.
4. Update the seed, the UI, the README API table, and `scripts/smoke.mjs`.
