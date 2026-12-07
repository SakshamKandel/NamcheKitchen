'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search, ArrowUpRight } from 'lucide-react';
import type { MenuItem } from '@/lib/db';
import { isAlcoholicCategory } from '@/lib/bar';
import { FLOOR_PLAN_ENABLED, RESERVATIONS_ENABLED } from '@/lib/features';
import { money } from './Shared';
import styles from './NamcheBarExplorer.module.css';

const CATEGORY_ORDER = [
  'Beers',
  'Spirits & Digestifs',
  'Signature Bar Drinks',
  'Zero-Proof Mocktails',
  'Hot Drinks & Traditional Teas',
  'Cold Drinks & Juice',
];

const TAP_BEER_COLLAGE = [
  {
    id: 'bar-craft-tap-beer',
    alt: 'Chilled craft IPA and amber ale poured fresh at the Namche Bar draft taps',
  },
  {
    id: 'bar-lug-tread-ale',
    alt: 'Cold golden local brewery ale with condensation on the Namche Bar counter',
  },
  {
    id: 'bar-budweiser-lager',
    alt: 'Crisp golden draft lager served chilled at Namche Bar',
  },
  {
    id: 'bar-corona-lime',
    alt: 'Chilled golden lager with fresh lime at Namche Bar',
  },
] as const;

const CATEGORY_LABELS: Record<string, { title: string; subtitle: string }> = {
  Beers: {
    title: 'Tap Beer & Local Breweries',
    subtitle: 'Crisp lagers, Ottawa craft IPAs, and chilled bottles poured fresh at the bar.',
  },
  'Spirits & Digestifs': {
    title: 'Fine Spirits & Digestifs',
    subtitle: 'Single-malt whisky, aged tequila, botanical gin, vodka, and smooth digestifs.',
  },
  'Signature Bar Drinks': {
    title: 'House Bar Creations',
    subtitle: 'Himalayan-spiced bar pours mixed to order by our bartender.',
  },
  'Zero-Proof Mocktails': {
    title: 'Zero-Proof Mocktails',
    subtitle: 'Bright mango lassi, spiced mohi, and saffron cardamom refreshments.',
  },
  'Hot Drinks & Traditional Teas': {
    title: 'Hot Drinks & Traditional Teas',
    subtitle: 'Slow-brewed masala milk tea, spiced black tea, and green tea.',
  },
  'Cold Drinks & Juice': {
    title: 'Cold Drinks & Juice',
    subtitle: 'Chilled canned beverages, water, and seasonal juices.',
  },
};

export default function NamcheBarExplorer({ items }: { items: MenuItem[] }) {
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const availableCategories = [...new Set(items.map(item => item.category))].sort((a, b) => {
    const idxA = CATEGORY_ORDER.indexOf(a);
    const idxB = CATEGORY_ORDER.indexOf(b);
    if (idxA === -1 && idxB === -1) return a.localeCompare(b);
    if (idxA === -1) return 1;
    if (idxB === -1) return -1;
    return idxA - idxB;
  });

  const visible = items.filter(
    item =>
      (category === null || item.category === category) &&
      `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className={styles.explorer}>
      <div className={styles.notice}>
        Alcoholic beverages are served in-restaurant only at Namche Bar (19+ with valid ID). Juice and canned
        non-alcoholic drinks are also available for online ordering.
      </div>

      <div className={styles.tools}>
        <div className={styles.categoryList} aria-label="Namche Bar categories">
          <button
            type="button"
            aria-pressed={category === null}
            onClick={() => setCategory(null)}
          >
            All ({items.length})
          </button>
          {availableCategories.map(name => (
            <button
              type="button"
              key={name}
              aria-pressed={category === name}
              onClick={() => setCategory(name)}
            >
              {CATEGORY_LABELS[name]?.title || name}
            </button>
          ))}
        </div>

        <label className={styles.search}>
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search beer, spirits, mocktails, teas…"
            aria-label="Search Namche Bar menu"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </label>
      </div>

      <p className={styles.count} aria-live="polite">
        {visible.length} bar selections · Ask our bartender for pours &amp; seasonal features
      </p>

      {visible.length === 0 ? (
        <div className="empty">
          <h2>No matching drinks.</h2>
          <p>Try clearing your filter or search term.</p>
          <button
            type="button"
            className="button dark"
            onClick={() => {
              setQuery('');
              setCategory(null);
            }}
          >
            Reset filters
          </button>
        </div>
      ) : (
        availableCategories
          .filter(cat => visible.some(item => item.category === cat))
          .map(cat => {
            const groupItems = visible.filter(item => item.category === cat);
            const alcoholic = isAlcoholicCategory(cat);
            const meta = CATEGORY_LABELS[cat];
            const isBeers = cat === 'Beers';

            return (
              <section key={cat} className={styles.section}>
                {isBeers && (
                  <>
                    <div className={styles.dineInBanner}>
                      <span className={styles.dineInBadge}>
                        <span className={styles.dineInDot} aria-hidden="true" />
                        NAMCHE BAR · DINE-IN ONLY
                      </span>
                    </div>

                    <div className={styles.collage} aria-label="Tap Beer and Local Breweries gallery">
                      {TAP_BEER_COLLAGE.map((photo, index) => (
                        <figure
                          key={photo.id}
                          className={`${styles.collageTile} ${
                            index === 0 || index === 3 ? styles.collageWide : styles.collageCompact
                          }`}
                        >
                          <img src={`/api/images/${photo.id}`} alt={photo.alt} loading="lazy" />
                        </figure>
                      ))}
                    </div>
                  </>
                )}

                <div className={styles.sectionHeader}>
                  <div>
                    {!isBeers &&
                      (alcoholic ? (
                        <span className={`${styles.dineInBadge} ${styles.sectionBadge}`}>
                          <span className={styles.dineInDot} aria-hidden="true" />
                          NAMCHE BAR · DINE-IN ONLY
                        </span>
                      ) : (
                        <span className={styles.sectionTag}>REFRESHMENTS &amp; TEAS</span>
                      ))}
                    <h2>{meta?.title || cat}</h2>
                    {meta?.subtitle && <p className={styles.sectionSubtitle}>{meta.subtitle}</p>}
                  </div>
                  <span className={styles.sectionCount}>
                    {String(groupItems.length).padStart(2, '0')}
                  </span>
                </div>

                {isBeers ? (
                  <ul className={styles.beerList}>
                    {groupItems.map(item => (
                      <li key={item.id} id={item.id} className={styles.beerListItem}>
                        <div className={styles.cardTop}>
                          <h3>{item.name}</h3>
                          <span className={styles.barTag}>At the Bar</span>
                        </div>
                        {item.description && <p className={styles.cardDesc}>{item.description}</p>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className={styles.cardGrid}>
                    {groupItems.map(item => (
                      <article key={item.id} id={item.id} className={styles.card}>
                        {item.image_id && (
                          <div className={styles.cardPhoto}>
                            <img
                              src={`/api/images/${item.image_id}`}
                              alt={item.name}
                              loading="lazy"
                            />
                          </div>
                        )}
                        <div className={styles.cardBody}>
                          <div className={styles.cardTop}>
                            <h3>{item.name}</h3>
                            {!alcoholic && item.price !== null ? (
                              <span className={styles.priceBadge}>{money(item.price)}</span>
                            ) : (
                              <span className={styles.barTag}>{alcoholic ? 'At the Bar' : 'Dine-In'}</span>
                            )}
                          </div>
                          {item.description && <p className={styles.cardDesc}>{item.description}</p>}
                          {item.price_note && !alcoholic && (
                            <span className={styles.cardNote}>{item.price_note}</span>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            );
          })
      )}

      <div className={styles.ctaStrip}>
        <div>
          <span className="eyebrow">NAMCHE BAR · 1230 WELLINGTON ST. W</span>
          {RESERVATIONS_ENABLED ? (
            FLOOR_PLAN_ENABLED ? (
              <>
                <h2>Ready for a table or a seat at the bar?</h2>
                <p>Select your individual seat at a table or at Namche Bar on our interactive floor map.</p>
              </>
            ) : (
              <>
                <h2>Ready for dinner or drinks at Namche?</h2>
                <p>
                  Request a table online for cold tap beer, spirits, mocktails, and fresh Nepali dishes—or call
                  (613) 761-1616.
                </p>
              </>
            )
          ) : (
            <>
              <h2>Visit us at Namche Bar.</h2>
              <p>
                Drop in on Wellington Street West for cold tap beer, spirits, mocktails, and fresh Nepali
                dishes—or call (613) 761-1616.
              </p>
            </>
          )}
        </div>
        <div className={styles.ctaButtons}>
          {RESERVATIONS_ENABLED ? (
            <Link href="/reservations" className="button gold">
              {FLOOR_PLAN_ENABLED ? 'Book a Table or Bar Seat' : 'Book a Table'} <ArrowUpRight size={18} />
            </Link>
          ) : (
            <Link href="/visit" className="button gold">
              Plan Your Visit <ArrowUpRight size={18} />
            </Link>
          )}
          <a href="https://online.namchekitchen.ca/" className="button outline">
            Online Order <ArrowUpRight size={18} />
          </a>
        </div>
      </div>
    </div>
  );
}
