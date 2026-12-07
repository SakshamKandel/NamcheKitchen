ALTER TABLE namche.reservations DROP CONSTRAINT IF EXISTS reservations_guests_check;
ALTER TABLE namche.reservations ADD CONSTRAINT reservations_guests_check CHECK (guests BETWEEN 1 AND 50);
