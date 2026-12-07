import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';

test('floor plan tables, validation schemas, bar price hiding, and copy rules hold', async () => {
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith('@/')) {
        return nextResolve(new URL('../' + specifier.slice(2) + '.ts', import.meta.url).href, context);
      }
      if (specifier.startsWith('.') && context.parentURL?.endsWith('.ts') && !/\.[a-z]+$/i.test(specifier)) {
        return nextResolve(specifier + '.ts', context);
      }
      return nextResolve(specifier, context);
    },
  });

  try {
    const {
      FLOOR_PLAN_TABLES,
      TABLE_BY_ID,
      isValidTableId,
      getTableLabel,
      timesOverlap,
    } = await import('../lib/floor-plan.ts');
    const { reservationSchema, reservationTableSchema } = await import('../lib/validation.ts');
    const { isAlcoholicCategory, formatBarDisplayBadge } = await import('../lib/bar.ts');

    // 1. Floor plan catalog integrity
    assert.ok(FLOOR_PLAN_TABLES.length >= 13);
    assert.equal(FLOOR_PLAN_TABLES.length, TABLE_BY_ID.size);
    assert.equal(isValidTableId('B2'), true);
    assert.equal(isValidTableId('BAR-1'), true);
    assert.equal(isValidTableId('INVALID-99'), false);
    assert.equal(getTableLabel('B2'), 'Window Booth 2 (B2)');
    assert.equal(getTableLabel(null), 'Best available');

    // 2. Time overlap boundary (±90 min)
    assert.equal(timesOverlap('18:00', '18:00'), true);
    assert.equal(timesOverlap('18:00', '19:29'), true);
    assert.equal(timesOverlap('18:00', '19:30'), false);
    assert.equal(timesOverlap('18:00', '16:30'), false);

    // 3. Reservation schema backward compatibility + table_id validation
    const todayPlus5 = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    const baseBooking = {
      name: 'Guest Name',
      email: 'guest@example.com',
      phone: '613-555-0100',
      date: todayPlus5,
      time: '18:30',
      guests: 2,
      notes: '',
    };
    assert.equal(reservationSchema.safeParse(baseBooking).success, true);
    assert.equal(reservationSchema.safeParse({ ...baseBooking, table_id: null }).success, true);
    assert.equal(reservationSchema.safeParse({ ...baseBooking, table_id: '' }).success, true);
    assert.equal(reservationSchema.safeParse({ ...baseBooking, table_id: 'B1' }).success, true);
    assert.equal(reservationSchema.safeParse({ ...baseBooking, table_id: 'NON_EXISTENT' }).success, false);

    const uuid = '12345678-1234-4234-8234-123456789abc';
    assert.equal(reservationTableSchema.safeParse({ id: uuid, table_id: 'BAR-2' }).success, true);
    assert.equal(reservationTableSchema.safeParse({ id: uuid, table_id: null }).success, true);
    assert.equal(reservationTableSchema.safeParse({ id: uuid, table_id: 'BAD' }).success, false);

    // 4. Alcoholic beverages never show a price
    for (const cat of ['Beers', 'Wines', 'Spirits & Digestifs', 'Signature Bar Drinks']) {
      assert.equal(isAlcoholicCategory(cat), true);
      assert.equal(formatBarDisplayBadge({ category: cat, price: 14 }), 'At the Bar');
      assert.equal(formatBarDisplayBadge({ category: cat, price: null }), 'At the Bar');
    }
    assert.equal(isAlcoholicCategory('Cold Drinks & Juice'), false);
    assert.equal(formatBarDisplayBadge({ category: 'Cold Drinks & Juice', price: 3 }), '$3');

    // 5. Public copy must not mention "cocktail" or "cocktails"
    const copyFiles = [
      'components/Header.tsx',
      'components/Footer.tsx',
      'components/PageSections.tsx',
      'components/NamcheBarSign.tsx',
      'components/NamcheBarSpotlight.tsx',
      'components/NamcheBarPageContent.tsx',
      'components/NamcheBarExplorer.tsx',
      'app/page.tsx',
      'app/namche-bar/page.tsx',
      'app/drinks/page.tsx',
    ];
    for (const file of copyFiles) {
      const content = await fs.readFile(new URL('../' + file, import.meta.url), 'utf8');
      assert.equal(/cocktail/i.test(content), false, `Unexpected "cocktail" wording in ${file}`);
    }

    // 6. Namche Bar pages & components must not display wine
    const barOnlyFiles = [
      'components/NamcheBarSign.tsx',
      'components/NamcheBarSpotlight.tsx',
      'components/NamcheBarPageContent.tsx',
      'components/NamcheBarExplorer.tsx',
      'app/namche-bar/page.tsx',
      'app/drinks/page.tsx',
    ];
    for (const file of barOnlyFiles) {
      const raw = await fs.readFile(new URL('../' + file, import.meta.url), 'utf8');
      const content = raw.replace('/^wines?$/i', '');
      assert.equal(/\bwines?\b/i.test(content), false, `Unexpected "wine" mention in ${file}`);
    }
  } finally {
    hook.deregister();
  }
});
