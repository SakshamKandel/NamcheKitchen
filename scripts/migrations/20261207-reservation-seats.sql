ALTER TABLE namche.reservations
  ADD COLUMN IF NOT EXISTS seat_ids text[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS reservations_date_seats_idx
  ON namche.reservations USING gin(seat_ids)
  WHERE cardinality(seat_ids) > 0;
