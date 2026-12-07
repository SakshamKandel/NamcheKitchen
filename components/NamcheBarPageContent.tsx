import Link from 'next/link';
import { getMenu } from '@/lib/db';
import { RESERVATIONS_ENABLED } from '@/lib/features';
import PageSections from './PageSections';
import NamcheBarSign from './NamcheBarSign';
import NamcheBarExplorer from './NamcheBarExplorer';
import styles from './NamcheBarPageContent.module.css';

export default async function NamcheBarPageContent() {
  const drinks = (await getMenu('drink')).filter(item => !/^wines?$/i.test(item.category.trim()));

  return (
    <>
      <section className={styles.hero}>
        <div className={styles.heroInner}>
          <div className={styles.heroCopy}>
            <NamcheBarSign variant="hero" />
            <h1>Namche Full-Service Bar &amp; Lounge</h1>
            <p className={styles.tagline}>Good Food. Great Drinks. Memorable Moments.</p>
            <p className={styles.lead}>
              Fully licensed and running at full capacity. Visit our welcoming bar for tap beer, local Ottawa
              breweries, top-shelf spirits, and zero-proof mocktails poured by our bartender.
            </p>
          </div>

          <div className={styles.gallery}>
            <figure className={styles.photoCard}>
              <img
                src="/api/images/namche-bar-live"
                alt="Our bartender pouring drinks for guests at Namche Bar"
              />
              <figcaption>Our bartender pouring fresh at Namche Bar</figcaption>
            </figure>
            <figure className={styles.photoCard}>
              <img
                src="/api/images/namche-bar-interior"
                alt="Namche Bar counter, stools, and Himalayan dining room"
              />
              <figcaption>1230 Wellington St. W · Dine-In Lounge &amp; Bar</figcaption>
            </figure>
          </div>
        </div>
      </section>

      <div className="menu-tabs">
        <Link href="/menu">Our Menu</Link>
        <Link href="/namche-bar" aria-current="page">
          Namche Bar
        </Link>
        {RESERVATIONS_ENABLED ? (
          <Link href="/reservations">Book a Table</Link>
        ) : (
          <a href="https://online.namchekitchen.ca/">Online Order ↗</a>
        )}
      </div>

      <NamcheBarExplorer items={drinks} />
      <PageSections page="drinks" />
    </>
  );
}
