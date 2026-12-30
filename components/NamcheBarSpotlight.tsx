import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { FLOOR_PLAN_ENABLED, RESERVATIONS_ENABLED } from '@/lib/features';
import NamcheBarSign from './NamcheBarSign';
import styles from './NamcheBarSpotlight.module.css';

export default function NamcheBarSpotlight({ fallback }: { fallback: boolean }) {
  return (
    <section className={`${styles.section} section-pad`} aria-labelledby="namche-bar-spotlight-title">
      <div className={styles.grid}>
        <div className={styles.copy}>
          <NamcheBarSign variant="compact" />
          <h2 id="namche-bar-spotlight-title" className={styles.heading}>
            Namche Full-Service Bar &amp; Lounge.
          </h2>
          <p className={styles.tagline}>Good Food. Great Drinks. Memorable Moments.</p>
          <p className={styles.lead}>
            Fully licensed and running at full capacity. Pull up a stool for cold tap beer, local Ottawa breweries,
            top-shelf spirits, and house mocktails poured by our bartender.
          </p>

          <ul className={styles.pills} aria-label="Namche Bar offerings">
            <li>Tap Beer</li>
            <li>Local Ottawa Breweries</li>
            <li>Top-Shelf Spirits</li>
            <li>Zero-Proof Mocktails</li>
          </ul>

          <div className={styles.actions}>
            <Link href="/namche-bar" className="button gold">
              Explore Namche Bar <ArrowUpRight size={18} />
            </Link>
            {RESERVATIONS_ENABLED && (
              <Link href="/reservations" className={styles.seatLink}>
                {FLOOR_PLAN_ENABLED ? 'Book a Bar Seat' : 'Book a Table'} <ArrowUpRight size={17} />
              </Link>
            )}
          </div>
        </div>

        <div className={styles.media}>
          <div className={styles.mainPhotoWrap}>
            <img
              src={fallback ? '/api/images/bar-collage-pour-trio-v2' : '/api/images/namche-bar-live'}
              alt={fallback ? 'Bartender pouring drinks' : 'Guests enjoying drinks and Nepali dishes at Namche Bar with our bartender'}
              loading="lazy"
            />
          </div>
          <div className={styles.insetPhotoWrap}>
            <img
              src={fallback ? '/api/images/bar-collage-namche-drinks-v2' : '/api/images/namche-bar-interior'}
              alt={fallback ? 'Drinks at Namche Bar' : 'Namche Bar counter and stools inside Namche Kitchen on Wellington Street West'}
              loading="lazy"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
