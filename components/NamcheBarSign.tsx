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
      <span className={styles.brandWord}>NAMCHE BAR</span>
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
