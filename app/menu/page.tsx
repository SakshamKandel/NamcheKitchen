import PageSections from '@/components/PageSections';
import Link from 'next/link';
import { getPublicMenu } from '@/lib/public-menu';
import MenuAvailability from '@/components/MenuAvailability';
import MenuExplorer from '@/components/MenuExplorer';
import { PageIntro } from '@/components/Shared';
export const dynamic='force-dynamic';
export const metadata={title:'Our Menu'};
export default async function MenuPage() {
  const { items, fallback } = await getPublicMenu('food');
  return (
    <>
      <PageIntro label="MADE WITH CARE. MEANT TO BE SHARED." title="A TASTE OF NEPAL.">
        <p>From street-food favourites to slow-simmered comforts.<br/>Find something familiar—or your new favourite.</p>
      </PageIntro>
      <div className="menu-tabs">
        <Link href="/menu" aria-current="page">Our Menu</Link>
        <Link href="/namche-bar">Namche Bar</Link>
        <a href="https://online.namchekitchen.ca/">Online Order ↗</a>
      </div>
      {fallback && <MenuAvailability />}
      <MenuExplorer items={items} />
      <PageSections page="menu" />
    </>
  );
}
