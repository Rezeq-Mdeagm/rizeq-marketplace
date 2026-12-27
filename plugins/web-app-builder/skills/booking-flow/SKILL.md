---
name: booking-flow
description: Designs and builds appointment, seat and reservation booking so that two people can never take the same slot. Use for booking pages or bots, calendars, seat maps, opening hours, cancellations and availability, and when double bookings or wrong times are reported.
---

# Booking flow

## The one rule

The database decides who gets the slot. Showing free times is only a hint, because someone else can take one while the customer is still looking.

For appointments with a length, in Postgres:

```sql
create extension if not exists btree_gist;

create table bookings (
  id bigint generated always as identity primary key,
  business_id bigint not null references businesses on delete cascade,
  customer_id uuid not null,
  day date not null,
  start_min int not null check (start_min between 0 and 1439),
  end_min int not null check (end_min > start_min and end_min <= 1440),
  status text not null default 'booked' check (status in ('booked', 'cancelled')),
  created_at timestamptz not null default now(),
  constraint no_overlap exclude using gist (
    business_id with =, day with =, int4range(start_min, end_min) with &&
  ) where (status = 'booked')
);
```

- A booking that ends at 10:30 and one that starts at 10:30 do not overlap, because the range leaves out its end.
- If several workers or rooms can be booked side by side, add `resource_id with =`.
- For seats, use a unique index on `(showing_id, seat_id) where status in ('held', 'booked')`. A hold needs an expiry time, and expired holds must be cleared in the same transaction that takes the seat.
- When the insert fails with `23P01` or `23505`, say that the time was just taken and show fresh times. Do not show an error page.

## Free times

Work out the times on the server, from opening hours, closed days, the length of the service, existing bookings and the current time:

- A slot must fit completely before closing time.
- Offer today's times only if they are still ahead, with some notice if the business wants it.
- Use the business's time zone for "today" and "now". Store the local day and minutes with the zone, or `timestamptz`. Never a bare local timestamp.
- Decide what happens on the two days a year when the clock changes, if the business is open at night.

Check all of it again when the booking is saved. Never trust a price, length or time that arrives from the browser or the chat.

## Customers

- Confirm with the service, day, time, place and price, in the customer's language.
- Let people cancel their own booking and only their own. Keep cancelled rows, and set the status.
- Limit how many upcoming bookings one person can hold.
- Tell the owner about new and cancelled bookings. If that message fails, the booking still stands.

## Test

1. Two requests for the same slot at the same moment: exactly one wins, and the other gets fresh times.
2. A long service next to a short one, touching but not overlapping.
3. The last slot of the day, a closed day, and a time that has already passed today.
4. A stranger trying to cancel someone else's booking.
5. A cancelled slot can be booked again.
6. Just after midnight in the business's time zone.
