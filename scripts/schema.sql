CREATE SCHEMA IF NOT EXISTS namche;
CREATE TABLE IF NOT EXISTS namche.images (id text PRIMARY KEY, mime text NOT NULL, data bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS namche.menu_items (id text PRIMARY KEY, name text NOT NULL, description text NOT NULL DEFAULT '', category text NOT NULL, kind text NOT NULL DEFAULT 'food' CHECK(kind IN ('food','drink')), price numeric(8,2) CHECK(price>=0), price_note text NOT NULL DEFAULT '', image_id text REFERENCES namche.images(id), available boolean NOT NULL DEFAULT true, featured boolean NOT NULL DEFAULT false, sort_order integer NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS namche.menu_categories (kind text NOT NULL CHECK (kind IN ('food','drink')), name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80 AND name=btrim(name)), PRIMARY KEY (kind,name));
CREATE UNIQUE INDEX IF NOT EXISTS menu_categories_kind_name_lower_idx ON namche.menu_categories(kind,lower(name));
CREATE TABLE IF NOT EXISTS namche.admins (id text PRIMARY KEY, username text UNIQUE NOT NULL, password_hash text NOT NULL);
CREATE TABLE IF NOT EXISTS namche.sessions (token_hash text PRIMARY KEY, admin_id text NOT NULL REFERENCES namche.admins(id), expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS namche.reservations (id uuid PRIMARY KEY, name text NOT NULL, email text NOT NULL, phone text NOT NULL, date date NOT NULL, time time NOT NULL, guests integer NOT NULL CHECK(guests BETWEEN 1 AND 50), notes text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','cancelled','completed')), cancellation_note text NOT NULL DEFAULT '' CHECK(char_length(cancellation_note) <= 1000), table_id text DEFAULT NULL CHECK(table_id IS NULL OR char_length(table_id) BETWEEN 2 AND 32), seat_ids text[] NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS reservations_date_idx ON namche.reservations(date);
CREATE INDEX IF NOT EXISTS reservations_date_table_idx ON namche.reservations(date, table_id) WHERE table_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS reservations_date_seats_idx ON namche.reservations USING gin(seat_ids) WHERE cardinality(seat_ids) > 0;
CREATE TABLE IF NOT EXISTS namche.reservation_closures (date date PRIMARY KEY, reason text NOT NULL DEFAULT '' CHECK (char_length(reason) <= 300), public_reason text NOT NULL DEFAULT '' CHECK (char_length(public_reason) <= 300), created_by text REFERENCES namche.admins(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS namche.rate_limits (key text PRIMARY KEY, count integer NOT NULL DEFAULT 1, expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS namche.site_notices (
  id text PRIMARY KEY,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 1000),
  type text NOT NULL CHECK (type IN ('announcement','closure','event')),
  starts_on date,
  ends_on date,
  event_date date,
  enabled boolean NOT NULL DEFAULT true,
  created_by text REFERENCES namche.admins(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (starts_on IS NULL OR ends_on IS NULL OR ends_on >= starts_on)
);
