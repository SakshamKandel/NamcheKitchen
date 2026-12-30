import Link from 'next/link';
import { getPublicMenu } from '@/lib/public-menu';
import MenuAvailability from './MenuAvailability';
import { RESERVATIONS_ENABLED } from '@/lib/features';
import PageSections from './PageSections';
import NamcheBarSign from './NamcheBarSign';
import NamcheBarExplorer from './NamcheBarExplorer';
import styles from './NamcheBarPageContent.module.css';

export default async function NamcheBarPageContent() {
  const { items, fallback } = await getPublicMenu('drink');
  const drinks = items.filter(item => !/^wines?$/i.test(item.category.trim()));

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
                src={fallback ? '/api/images/bar-collage-pour-trio-v2' : '/api/images/namche-bar-live'}
                alt="Bartender pouring drinks at the bar"
              />
              <figcaption>Our bartender pouring fresh at Namche Bar</figcaption>
            </figure>
            <figure className={styles.photoCard}>
              <img
                src={fallback ? '/api/images/bar-collage-namche-drinks-v2' : '/api/images/namche-bar-interior'}
                alt={fallback ? 'Drinks at Namche Bar' : 'Namche Bar counter, stools, and Himalayan dining room'}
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

      {fallback && <MenuAvailability />}
      <NamcheBarExplorer items={drinks} />
      <PageSections page="drinks" />
    </>
  );
}
