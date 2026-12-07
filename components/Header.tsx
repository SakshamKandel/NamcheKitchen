'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import { Menu, X, ArrowUpRight } from 'lucide-react';
import styles from './Header.module.css';
import SiteNotices from './SiteNotices';

const NAV_LINKS = [
  ['/menu', 'Our Menu'],
  ['/namche-bar', 'Namche Bar'],
  ['/catering', 'Catering'],
  ['/about', 'Our Story'],
  ['/visit', 'Visit Us'],
] as const;

export default function Header() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);

  return (
    <div className={styles.frame}>
      {path === '/' && <SiteNotices />}
      <div className={styles.navAnchor}>
        <header className={styles.header}>
          <Link className={styles.brand} href="/" aria-label="Namche Kitchen home">
            <img src="/api/images/logo" alt="" />
          </Link>
          <button
            className={styles.toggle}
            aria-label={open ? 'Close navigation' : 'Open navigation'}
            aria-expanded={open}
            aria-controls="main-navigation"
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={21} /> : <Menu size={21} />}
          </button>
          <nav
            id="main-navigation"
            className={`${styles.nav} ${open ? styles.open : ''}`}
            aria-label="Main navigation"
          >
            {NAV_LINKS.map(([href, label]) => {
              const isCurrent = href === '/namche-bar' ? path === '/namche-bar' || path === '/drinks' : path === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={href === '/namche-bar' ? styles.barLink : undefined}
                  aria-current={isCurrent ? 'page' : undefined}
                >
                  {label}
                  {href === '/namche-bar' && <span className={styles.barDot} aria-hidden="true" />}
                </Link>
              );
            })}
            <Link className={styles.reserve} href="/reservations" aria-current={path === '/reservations' ? 'page' : undefined}>
              Book a Table
            </Link>
            <a className={styles.order} href="https://online.namchekitchen.ca/">
              Online Order <ArrowUpRight size={16} />
            </a>
          </nav>
        </header>
      </div>
    </div>
  );
}
