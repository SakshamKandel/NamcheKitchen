import Link from 'next/link';
import { ArrowUpRight, Beer, Wine, Sparkles, GlassWater } from 'lucide-react';
import NamcheBarSign from './NamcheBarSign';
import styles from './NamcheBarSpotlight.module.css';

export default function NamcheBarSpotlight() {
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
            fine wines, spirits, and house mocktails poured by our bartender.
          </p>

          <ul className={styles.pills} aria-label="Namche Bar offerings">
            <li>
              <Beer size={16} aria-hidden="true" />
              <span>Tap Beer &amp; Local Brews</span>
            </li>
            <li>
              <Wine size={16} aria-hidden="true" />
              <span>Fine Wines</span>
            </li>
            <li>
              <Sparkles size={16} aria-hidden="true" />
              <span>Top-Shelf Spirits</span>
            </li>
            <li>
              <GlassWater size={16} aria-hidden="true" />
              <span>Zero-Proof Mocktails</span>
            </li>
          </ul>

          <div className={styles.actions}>
            <Link href="/namche-bar" className="button gold">
              Explore Namche Bar <ArrowUpRight size={18} />
            </Link>
            <Link href="/reservations" className={styles.seatLink}>
              Book a Bar Seat <ArrowUpRight size={17} />
            </Link>
          </div>
        </div>

        <div className={styles.media}>
          <div className={styles.mainPhotoWrap}>
            <img
              src="/api/images/namche-bar-live"
              alt="Guests enjoying drinks and Nepali dishes at Namche Bar with our bartender"
              loading="lazy"
            />
            <span className={styles.photoTag}>Full-Service Bartender · Dine-In</span>
          </div>
          <div className={styles.insetPhotoWrap}>
            <img
              src="/api/images/namche-bar-interior"
              alt="Namche Bar counter and stools inside Namche Kitchen on Wellington Street West"
              loading="lazy"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
