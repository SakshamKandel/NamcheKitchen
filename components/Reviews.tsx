import { sql } from '@/lib/db';
import GoogleReviewsCarousel, { GoogleReview, GoogleReviewSummary } from './GoogleReviewsCarousel';

type Feed = {
  bio?: { name?: string; overall_star_rating?: number; rating_count?: number; link?: string };
  reviews?: Array<{
    id?: string;
    reviewer_name?: string;
    rating?: number;
    review_text?: string;
    review_date_time?: string;
    reviewer_photo_link?: string;
    reviewer_link?: string;
    images?: string[];
  }>;
};

const DEFAULT_GOOGLE_LINK = 'https://www.google.com/maps/search/?api=1&query=Namche%20Kitchen&query_place_id=ChIJA3B5pfMFzkwRMFNBdR2xHxE';

async function getGoogleReviews() {
  const dbRows = process.env.BOOKING_MYSQL_URL
    ? await (await import('@/lib/mysql-reviews')).savedReviews().catch(() => [])
    : await sql<{ id: string; name: string; text: string; rating: number }[]>`
    select id, name, coalesce(nullif(body, ''), excerpt) as text, rating
    from namche.reviews
    order by sort_order
  `.catch(() => []);

  const nancyRow = dbRows.find(row => row.id === 'nancy-worsfold' || /nancy\s+worsfold/i.test(row.name));
  const pinnedNancy: GoogleReview | null = nancyRow
    ? {
        id: nancyRow.id,
        name: nancyRow.name,
        rating: nancyRow.rating,
        text: nancyRow.text,
        date: 'Latest review',
        badge: 'Local Guide · 17 reviews',
        subRatings: 'Food: 5/5 · Service: 5/5 · Atmosphere: 5/5',
        link: DEFAULT_GOOGLE_LINK,
      }
    : null;

  try {
    const response = await fetch('https://data.accentapi.com/feed/25717250.json?nocache=' + Date.now(), {
      cache: 'no-store',
      signal: AbortSignal.timeout(3500),
    });
    if (response.ok) {
      const feed = (await response.json()) as Feed;
      const summary: GoogleReviewSummary = {
        name: feed.bio?.name || 'Namche Kitchen',
        rating: feed.bio?.overall_star_rating || 4.9,
        count: feed.bio?.rating_count || 0,
        link: feed.bio?.link || DEFAULT_GOOGLE_LINK,
      };
      const feedReviews = (feed.reviews || [])
        .filter(r => r.review_text && (r.rating ?? 5) >= 4)
        .sort((a, b) => {
          const timeA = a.review_date_time ? new Date(a.review_date_time).getTime() : 0;
          const timeB = b.review_date_time ? new Date(b.review_date_time).getTime() : 0;
          return timeB - timeA;
        })
        .map((r, index): GoogleReview => ({
          id: r.id || String(index),
          name: r.reviewer_name || 'Google guest',
          rating: r.rating || 5,
          text: r.review_text || '',
          date: r.review_date_time
            ? new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium' }).format(new Date(r.review_date_time))
            : 'Recent review',
          photo: r.reviewer_photo_link,
          images: r.images,
          link: r.reviewer_link || summary.link,
        }));

      if (feedReviews.length) {
        const hasNancy = feedReviews.some(r => /nancy\s+worsfold/i.test(r.name));
        if (pinnedNancy && !hasNancy) {
          summary.count = summary.count > 0 ? summary.count + 1 : feedReviews.length + 1;
          return {
            summary,
            reviews: [{ ...pinnedNancy, link: summary.link }, ...feedReviews],
          };
        }
        return { summary, reviews: feedReviews };
      }
    }
  } catch {}

  const fallbackReviews: GoogleReview[] = dbRows.map(r => {
    if (r.id === 'nancy-worsfold' && pinnedNancy) return pinnedNancy;
    return {
      id: r.id,
      name: r.name,
      rating: r.rating,
      text: r.text,
      date: 'Google review',
      link: DEFAULT_GOOGLE_LINK,
    };
  });

  return {
    summary: {
      name: 'Namche Kitchen',
      rating: 4.9,
      count: fallbackReviews.length,
      link: DEFAULT_GOOGLE_LINK,
    },
    reviews: fallbackReviews,
  };
}

export default async function Reviews() {
  const { summary, reviews } = await getGoogleReviews();
  if (!reviews.length) return null;
  return (
    <section className="review-section">
      <div className="section-heading">
        <div>
          <span className="eyebrow">KIND WORDS FROM OUR TABLE</span>
          <h2>
            Good food.
            <br />
            <em>Happy people.</em>
          </h2>
        </div>
        <div>
          <p>Latest Google reviews from guests who’ve shared a meal with us.</p>
          <a className="text-link" href={summary.link} target="_blank" rel="noreferrer">
            Find us on Google <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
      <GoogleReviewsCarousel reviews={reviews} summary={summary} />
    </section>
  );
}
