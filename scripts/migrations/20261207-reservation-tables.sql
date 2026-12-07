ALTER TABLE namche.reservations
  ADD COLUMN IF NOT EXISTS table_id text DEFAULT NULL
  CHECK (table_id IS NULL OR char_length(table_id) BETWEEN 2 AND 32);

CREATE INDEX IF NOT EXISTS reservations_date_table_idx
  ON namche.reservations(date, table_id)
  WHERE table_id IS NOT NULL;
