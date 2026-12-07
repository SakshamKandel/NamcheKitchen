import styles from './NamcheBarSign.module.css';

export default function NamcheBarSign({
  variant = 'compact',
}: {
  variant?: 'compact' | 'hero';
}) {
  return (
    <div
      className={`${styles.sign} ${variant === 'hero' ? styles.hero : styles.compact}`}
      aria-label="Namche Bar — Fully Licensed, Running at Full Capacity"
    >
      <div className={styles.rivetTl} aria-hidden="true" />
      <div className={styles.rivetTr} aria-hidden="true" />
      <div className={styles.rivetBl} aria-hidden="true" />
      <div className={styles.rivetBr} aria-hidden="true" />

      <div className={styles.inner}>
        <div className={styles.topRow}>
          <span className={styles.licensedSeal}>FULLY LICENSED</span>
          <span className={styles.capacityTag}>
            <span className={styles.liveDot} aria-hidden="true" />
            RUNNING AT FULL CAPACITY
          </span>
        </div>

        <div className={styles.titleRow}>
          <svg
            className={styles.peakIcon}
            viewBox="0 0 48 22"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M2 20L15 5L23 14L31 3L46 20"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M11 10.5L15 8.5L18.5 11.5M27.5 7.5L31 6L35 9.5"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.7"
            />
          </svg>
          <span className={styles.brandWord}>NAMCHE BAR</span>
        </div>

        <div className={styles.bottomRow}>
          <span>TAP BEER</span>
          <span aria-hidden="true">·</span>
          <span>LOCAL BREWERIES</span>
          <span aria-hidden="true">·</span>
          <span>WINE &amp; SPIRITS</span>
          <span aria-hidden="true">·</span>
          <span>MOCKTAILS</span>
        </div>
      </div>
    </div>
  );
}
