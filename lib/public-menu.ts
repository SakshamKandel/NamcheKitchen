import { getMenu, type MenuItem } from './db';
import sourceMenu from './source-menu.json';

let retryAt = 0;

// Never use the backup for staff, availability checks, or reservation writes.
export async function getPublicMenu(kind: 'food' | 'drink'): Promise<{ items: MenuItem[]; fallback: boolean }> {
  if (Date.now() >= retryAt) {
    try {
      return { items: await getMenu(kind), fallback: false };
    } catch (error) {
      const code = (error as { code?: string })?.code;
      console.error('Live menu unavailable, using restaurant source menu', code);
      if (code === '53000') retryAt = Date.now() + 30_000;
    }
  }
  return { items: sourceMenu.filter(item => item.kind === kind), fallback: true };
}
