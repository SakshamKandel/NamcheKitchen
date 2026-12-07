import HeroImage from '@/components/HeroImage';
import PageSections from '@/components/PageSections';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { getMenu } from '@/lib/db';
import { TableCTA, money } from '@/components/Shared';
import Reviews from '@/components/Reviews';
import NamcheBarSpotlight from '@/components/NamcheBarSpotlight';
import { RESERVATIONS_ENABLED } from '@/lib/features';
export const dynamic = 'force-dynamic';
export default async function Home() {
  const menu = await getMenu();
  const featured = menu.filter(x => x.featured).slice(0, 4);
  return (
    <>
      <section className="hero">
        <HeroImage />
        <div className="hero-shade" />
        <div className="hero-content">
          <Link href="/namche-bar" className="hero-bar-pill">
            Fully Licensed · Namche Bar Open
            <ArrowUpRight size={14} />
          </Link>
          <span className="eyebrow">NAMASTE &amp; WELCOME</span>
          <h1>
            Namche Kitchen
            <br />
            <span>The Taste of Nepal.</span>
          </h1>
          <p>
            Authentic Nepali flavours, lovingly prepared and warmly
            <br className="desktop-break" /> served in the heart of Ottawa.
          </p>
          <div className="hero-actions">
            <Link className="button gold" href="/menu">
              Explore our menu <ArrowUpRight size={19} />
            </Link>
            <a className="button order-hero" href="https://online.namchekitchen.ca/">
              Online Order <ArrowUpRight size={19} />
            </a>
            {RESERVATIONS_ENABLED && (
              <Link className="button outline" href="/reservations">
                Book a Table <ArrowUpRight size={19} />
              </Link>
            )}
          </div>
        </div>
      </section>
      <section id="welcome" className="welcome section-pad">
        <div className="welcome-photo">
          <img src="/api/images/welcome-food" alt="A Nepali Khaja Set platter, ready to share" loading="lazy" />
        </div>
        <div>
          <h2>
            From our home
            <br />
            to <em>your table.</em>
          </h2>
          <p>Welcome to Namche Kitchen, where the flavours, warmth, and hospitality of Nepal come to your table.</p>
          <p>
            From our beloved momo to comforting curries and Himalayan favourites, every plate is prepared with care.
            We’re delighted to have you at our table.
          </p>
          <p>Stay for masala chai, mango lassi, cold tap beer, or a drink at our fully licensed Namche Bar.</p>
          <Link className="text-link" href="/about">
            Get to know Namche <ArrowUpRight size={20} />
          </Link>
        </div>
      </section>
      <NamcheBarSpotlight />
      <section className="allergy-notice section-pad" aria-labelledby="allergy-title">
        <div>
          <span className="eyebrow">DINING WITH CARE</span>
          <h2 id="allergy-title">Allergy information.</h2>
        </div>
        <p>
          We care about your dining experience and your safety. Please let our staff know about any food allergies or
          dietary restrictions before ordering. While we take care, our dishes may contain or come into contact with
          wheat, eggs, nuts, dairy, and other allergens.
        </p>
      </section>
      <section className="signature section-pad">
        <div className="section-heading">
          <div>
            <span className="eyebrow">A FEW HOUSE FAVOURITES</span>
            <h2>
              Love at
              <br />
              <em>first bite.</em>
            </h2>
          </div>
          <div>
            <p>
              Familiar comforts. New discoveries.
              <br />
              All made with a little Nepali soul.
            </p>
            <Link href="/menu" className="text-link">
              View the full menu <ArrowUpRight size={19} />
            </Link>
          </div>
        </div>
        <div className="signature-grid">
          {featured.map(item => (
            <Link href={'/menu#' + item.id} className="signature-card" key={item.id}>
              <div className="dish-photo">
                {item.image_id && <img src={'/api/images/' + item.image_id} alt={item.name} loading="lazy" />}
              </div>
              <div className="dish-title">
                <h3>{item.name}</h3>
                <span>{money(item.price)}</span>
              </div>
              <div className="dish-bottom">
                <span>{item.category}</span>
                <ArrowUpRight size={22} />
              </div>
            </Link>
          ))}
        </div>
      </section>
      <section className="chef-section">
        <div className="chef-photo">
          <img src="/api/images/chef" alt="Shailesh Bhattarai, Head Chef at Namche Kitchen" loading="lazy" />
          <span className="photo-caption">SH A I L E S H&nbsp; B H A T T A R A I</span>
        </div>
        <div className="chef-copy">
          <span className="eyebrow">THE HANDS BEHIND THE FLAVOUR</span>
          <h2>
            15 years of passion.
            <br />
            <em>A lifetime of culture.</em>
          </h2>
          <blockquote>
            “Cooking is more than a profession to me—it is a passion and a way to share the flavours and traditions of
            Nepal.”
          </blockquote>
          <p className="chef-name">
            Shailesh Bhattarai<span>HEAD CHEF</span>
          </p>
          <Link href="/about#chef" className="text-link">
            A message from our chef <ArrowUpRight size={19} />
          </Link>
        </div>
      </section>
      <section className="gather section-pad">
        <div>
          <span className="eyebrow">MAKE ROOM FOR EVERYONE</span>
          <h2>
            Big occasions.
            <br />
            <em>Nepali hospitality.</em>
          </h2>
          <p>
            Bring the flavours of the Himalayas to your next gathering. Thoughtful menus, generous platters, and food
            worth sharing.
          </p>
          <Link href="/catering" className="button dark">
            Discover our catering <ArrowUpRight size={19} />
          </Link>
        </div>
        <img src="/api/images/catering-bitroot" alt="Hakka noodles prepared at Namche Kitchen" loading="lazy" />
      </section>
      <PageSections page="home" />
      <Reviews />
      <TableCTA />
    </>
  );
}



