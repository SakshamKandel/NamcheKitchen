export const ALCOHOLIC_CATEGORIES = new Set([
  'Beers',
  'Wines',
  'Spirits & Digestifs',
  'Signature Bar Drinks',
  'Himalayan Cocktails',
]);

export function isAlcoholicCategory(category: string): boolean {
  return ALCOHOLIC_CATEGORIES.has(category);
}

export function formatBarDisplayBadge(item: { category: string; price: number | null }): string {
  if (isAlcoholicCategory(item.category)) {
    return 'At the Bar';
  }
  if (item.price === null) {
    return 'Dine-In';
  }
  const num = Number(item.price);
  return `$${num.toFixed(num % 1 ? 2 : 0)}`;
}
