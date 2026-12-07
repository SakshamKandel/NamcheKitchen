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
      <span className={styles.eyebrow}>FULLY LICENSED · RUNNING AT FULL CAPACITY</span>
      <div className={styles.titleRow}>
        <svg
          className={styles.peakIcon}
          viewBox="0 0 44 20"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2 18L14 4L22 13L30 2L42 18"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className={styles.brandWord}>NAMCHE BAR</span>
      </div>
      <div className={styles.meta}>
        <span>Tap Beer</span>
        <span aria-hidden="true">·</span>
        <span>Local Breweries</span>
        <span aria-hidden="true">·</span>
        <span>Spirits</span>
        <span aria-hidden="true">·</span>
        <span>Mocktails</span>
      </div>
    </div>
  );
}
