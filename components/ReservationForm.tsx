'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check } from 'lucide-react';
import { formatSeatSelection } from '@/lib/floor-plan';
import { FLOOR_PLAN_ENABLED } from '@/lib/features';
import FloorPlan3D from './FloorPlan3D';
import styles from './ReservationForm.module.css';
import { address, signup } from '@/lib/marketing-shared';

type Availability = {
  historyPending?: boolean;
  closedDates: string[];
  closures: { date: string; reason: string }[];
  today: string;
  maxDate: string;
};

const closedDateMessage = 'Reservations are closed on this date. Please choose another day.';
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function formatDate(date: string) {
  return new Intl.DateTimeFormat('en-CA', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

export default function ReservationForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState<{ id: string; seatLabel: string | null } | null>(null);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [guests, setGuests] = useState(2);
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [bookedSeatIds, setBookedSeatIds] = useState<string[]>([]);
  const [seatNotice, setSeatNotice] = useState('');
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [availabilityStatus, setAvailabilityStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [rejectedDate, setRejectedDate] = useState('');
  const [rejectedReason, setRejectedReason] = useState('');
  const availabilityRequest = useRef<AbortController | null>(null);

  const refreshAvailability = useCallback(async (force = false) => {
    if (availabilityRequest.current) {
      if (!force) return;
      availabilityRequest.current.abort();
    }
    const controller = new AbortController();
    availabilityRequest.current = controller;
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 10000);
    setAvailabilityStatus('loading');
    try {
      const response = await fetch('/api/reservations/availability', {
        cache: 'no-store',
        signal: controller.signal,
      });
      const result = await response.json();
      if (
        !response.ok ||
        !Array.isArray(result.closedDates) ||
        !result.closedDates.every((date: unknown) => typeof date === 'string' && datePattern.test(date)) ||
        (result.closures !== undefined &&
          (!Array.isArray(result.closures) ||
            !result.closures.every((closure: unknown) => {
              if (!closure || typeof closure !== 'object') return false;
              const item = closure as Record<string, unknown>;
              return (
                typeof item.date === 'string' &&
                datePattern.test(item.date) &&
                typeof item.reason === 'string' &&
                item.reason.length <= 300
              );
            }))) ||
        typeof result.today !== 'string' ||
        !datePattern.test(result.today) ||
        typeof result.maxDate !== 'string' ||
        !datePattern.test(result.maxDate) ||
        result.maxDate < result.today
      ) {
        throw new Error('Availability is unavailable.');
      }
      if (controller.signal.aborted) return;
      setAvailability({
        historyPending: result.historyPending === true,
        closedDates: [...new Set<string>(result.closedDates)]
          .filter(date => date >= result.today && date <= result.maxDate)
          .sort(),
        closures: (result.closures || []).filter(
          (closure: { date: string; reason: string }) =>
            closure.date >= result.today && closure.date <= result.maxDate,
        ),
        today: result.today,
        maxDate: result.maxDate,
      });
      setRejectedDate('');
      setRejectedReason('');
      setAvailabilityStatus('ready');
    } catch {
      if (availabilityRequest.current === controller && (!controller.signal.aborted || timedOut)) {
        setAvailabilityStatus('error');
      }
    } finally {
      clearTimeout(timeout);
      if (availabilityRequest.current === controller) availabilityRequest.current = null;
    }
  }, []);

  useEffect(() => {
    void refreshAvailability();
    const refresh = () => {
      void refreshAvailability();
    };
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      availabilityRequest.current?.abort();
      availabilityRequest.current = null;
    };
  }, [refreshAvailability]);

  const dateClosed = Boolean(
    selectedDate && (availability?.closedDates.includes(selectedDate) || rejectedDate === selectedDate),
  );
  const dateOutsideRange = Boolean(
    selectedDate && availability && (selectedDate < availability.today || selectedDate > availability.maxDate),
  );
  const selectedClosureReason =
    availability?.closures.find(closure => closure.date === selectedDate)?.reason ||
    (rejectedDate === selectedDate ? rejectedReason : '');
  const dateError = dateClosed
    ? selectedClosureReason
      ? `Reservations are closed on this date. ${selectedClosureReason} Please choose another day.`
      : closedDateMessage
    : dateOutsideRange && availability
      ? `Please choose a date from ${formatDate(availability.today)} through ${formatDate(availability.maxDate)}.`
      : '';
  const closedDates = availability?.closedDates ?? [];
  const hasAvailabilityNotice = availabilityStatus !== 'ready' || closedDates.length > 0 || availability?.historyPending;

  const refreshBookedSeats = useCallback(async (date: string, time: string) => {
    if (!datePattern.test(date)) {
      setBookedSeatIds([]);
      return;
    }
    try {
      const qs = new URLSearchParams({ date });
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) qs.set('time', time);
      const response = await fetch(`/api/reservations/tables?${qs.toString()}`, { cache: 'no-store' });
      if (!response.ok) return;
      const result = await response.json();
      if (Array.isArray(result.bookedSeatIds)) {
        const nextBooked = result.bookedSeatIds.filter((x: unknown): x is string => typeof x === 'string');
        setBookedSeatIds(nextBooked);
        const bookedSet = new Set(nextBooked);
        setSelectedSeatIds(current => {
          const filtered = current.filter(id => !bookedSet.has(id));
          if (filtered.length !== current.length) {
            setSeatNotice('Some selected seats are already booked for this time and were cleared.');
          }
          return filtered;
        });
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!FLOOR_PLAN_ENABLED || !selectedDate || dateClosed || dateOutsideRange) {
      setBookedSeatIds([]);
      return;
    }
    void refreshBookedSeats(selectedDate, selectedTime);
  }, [selectedDate, selectedTime, dateClosed, dateOutsideRange, refreshBookedSeats]);

  function handleGuestsChange(nextGuests: number) {
    setGuests(nextGuests);
    if (!FLOOR_PLAN_ENABLED) return;
    setSelectedSeatIds(current => {
      if (current.length > nextGuests) {
        setSeatNotice(`Adjusted seat selection to match ${nextGuests} ${nextGuests === 1 ? 'guest' : 'guests'}.`);
        return current.slice(0, nextGuests);
      }
      setSeatNotice('');
      return current;
    });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || availabilityStatus !== 'ready' || !availability || dateError) return;
    setBusy(true);
    setError('');
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch('/api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...data,
            marketingOptIn: data.marketingOptIn === 'yes',
          guests,
          seat_ids: FLOOR_PLAN_ENABLED ? selectedSeatIds : [],
        }),
      });
      const result = await response.json();
      if (response.status === 409 && result.code === 'RESERVATION_DATE_CLOSED') {
        setRejectedDate(String(data.date));
        setRejectedReason(typeof result.reason === 'string' ? result.reason : '');
        void refreshAvailability(true);
        return;
      }
      if (response.status === 409 && result.code === 'SEATS_ALREADY_BOOKED') {
        setSelectedSeatIds([]);
        setError(result.error || 'One or more seats were just reserved. Please pick other seats.');
        void refreshBookedSeats(selectedDate, selectedTime);
        return;
      }
      if (!response.ok) throw new Error(result.error || 'Please try again.');
      if (typeof result.id !== 'string') throw new Error('Please try again.');
      setSuccess({
        id: result.id,
        seatLabel: FLOOR_PLAN_ENABLED && selectedSeatIds.length ? formatSeatSelection(selectedSeatIds) : null,
      });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (success)
    return (
      <div className="reservation-success" role="status">
        <div className="success-icon">
          <Check size={32} />
        </div>
        <span className="eyebrow">WE LOOK FORWARD TO WELCOMING YOU</span>
        <h2>REQUEST RECEIVED.</h2>
        <p>
          Our team will contact you by phone or email to confirm your table. Your reservation is pending until you hear
          from us.
        </p>
        {success.seatLabel && (
          <p className="reference">
            Preferred seating: <strong>{success.seatLabel}</strong>
          </p>
        )}
        <p className="reference">Reference: {success.id.slice(0, 8).toUpperCase()}</p>
        <a href="/menu" className="button dark">
          Explore the menu <ArrowUpRight size={18} />
        </a>
      </div>
    );

  return (
    <form onSubmit={submit} className="reservation-form">
      <div className="form-heading">
        <span className="eyebrow">A PLACE AT OUR TABLE</span>
        <h2>LET’S MAKE PLANS.</h2>
      </div>
      {hasAvailabilityNotice && (
        <div className={styles.availability} id="reservation-availability" aria-live="polite">
          {availabilityStatus === 'loading' && <p role="status">Checking reservation availability…</p>}
          {availability?.historyPending && (
            <p role="status">We’re checking availability by hand. Your request is pending until our team confirms.
              For an urgent booking, call <a href="tel:+16137611616">(613) 761-1616</a>.</p>
          )}
          {availabilityStatus === 'error' && (
            <div role="alert">
              <p>We couldn’t check availability. Call <a href="tel:+16137611616">(613) 761-1616</a> to book, or try again. Your details will stay here.</p>
              <button type="button" className={styles.retry} onClick={() => void refreshAvailability()}>
                Retry availability
              </button>
            </div>
          )}
          {closedDates.length > 0 && (
            <div>
              <p>
                <strong>Reservations are closed on:</strong>
              </p>
              <ul className={styles.closureList}>
                {closedDates.slice(0, 3).map(date => {
                  const reason = availability?.closures.find(closure => closure.date === date)?.reason;
                  return (
                    <li key={date}>
                      <time dateTime={date}>{formatDate(date)}</time>
                      {reason && <span className={styles.closureReason}>{reason}</span>}
                    </li>
                  );
                })}
              </ul>
              {closedDates.length > 3 && (
                <details className={styles.dates}>
                  <summary>View all {closedDates.length} closed dates</summary>
                  <ul>
                    {closedDates.map(date => {
                      const reason = availability?.closures.find(closure => closure.date === date)?.reason;
                      return (
                        <li key={date}>
                          <time dateTime={date}>{formatDate(date)}</time>
                          {reason && <span className={styles.closureReason}>{reason}</span>}
                        </li>
                      );
                    })}
                  </ul>
                </details>
              )}
            </div>
          )}
        </div>
      )}
      <div className="form-grid">
        <label>
          Preferred date
          <input
            name="date"
            type="date"
            min={availability?.today}
            max={availability?.maxDate}
            value={selectedDate}
            onChange={event => {
              setSelectedDate(event.target.value);
              setError('');
              setSeatNotice('');
            }}
            onFocus={() => void refreshAvailability()}
            aria-invalid={dateError ? true : undefined}
            aria-describedby={
              dateError
                ? `reservation-availability reservation-date-error`
                : hasAvailabilityNotice
                  ? 'reservation-availability'
                  : undefined
            }
            required
          />
          {dateError && (
            <span className={styles.dateError} id="reservation-date-error" role="alert">
              {dateError}
            </span>
          )}
        </label>
        <label>
          Preferred time (Ottawa)
          <input
            name="time"
            type="time"
            value={selectedTime}
            onChange={event => {
              setSelectedTime(event.target.value);
              setError('');
              setSeatNotice('');
            }}
            required
          />
        </label>
        <label>
          Guests
          <select
            name="guests"
            value={guests}
            onChange={event => handleGuestsChange(Number(event.target.value))}
          >
            {Array.from({ length: 50 }, (_, index) => (
              <option value={index + 1} key={index}>
                {index + 1} {index ? 'guests' : 'guest'}
              </option>
            ))}
          </select>
        </label>
        <label>
          Your name
          <input name="name" required minLength={2} maxLength={100} autoComplete="name" placeholder="Full name" />
        </label>
        <label>
          Email address
          <input
            name="email"
            type="email"
            required
            maxLength={200}
            autoComplete="email"
            placeholder="you@example.com"
          />
        </label>
        <label>
          Phone number
          <input
            name="phone"
            type="tel"
            required
            minLength={7}
            maxLength={25}
            autoComplete="tel"
            placeholder="(613) 000-0000"
          />
        </label>

        {FLOOR_PLAN_ENABLED && (
          <div className={`span-2 ${styles.floorSection}`}>
            <div className={styles.floorHeader}>
              <div>
                <span className={styles.floorEyebrow}>SEATING PREFERENCE · OPTIONAL</span>
                <h3>Select your seats</h3>
              </div>
              <span className={styles.selectedSummary}>
                {selectedSeatIds.length ? formatSeatSelection(selectedSeatIds) : 'Best available'}
              </span>
            </div>
            {seatNotice && (
              <p className={styles.tableNotice} role="status">
                {seatNotice}
              </p>
            )}
            <FloorPlan3D
              mode="client"
              guests={guests}
              selectedSeatIds={selectedSeatIds}
              bookedSeatIds={bookedSeatIds}
              onChangeSeats={nextSeats => {
                setSelectedSeatIds(nextSeats);
                setSeatNotice('');
                setError('');
              }}
              disabled={busy}
            />
          </div>
        )}

        <label className="span-2">
          Anything we should know? <span className="optional">Optional</span>
          <textarea
            name="notes"
            rows={3}
            maxLength={1000}
            placeholder="A special occasion, accessibility needs, or dietary requirements…"
          />
        </label>
      </div>
      <label className="honeypot" aria-hidden="true">
        Website
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      <label className={styles.offers}>
        <input type="checkbox" name="marketingOptIn" value="yes"/>
        <span>{signup}<small>Optional · {address} · (613) 761-1616</small></span>
      </label>
      <p className="form-note">
        We use your contact details to manage your booking. Promotional emails are optional. <a href="/privacy">Privacy policy</a>
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="button dark" disabled={busy || availabilityStatus !== 'ready' || Boolean(dateError)}>
        {busy ? 'Sending request…' : availabilityStatus === 'loading' ? 'Checking availability…' : 'Request your table'}
        <ArrowUpRight size={18} />
      </button>
    </form>
  );
}
