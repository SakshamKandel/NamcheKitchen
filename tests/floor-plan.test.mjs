import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { registerHooks } from 'node:module';

test('floor plan seats, validation schemas, bar price hiding, and copy rules hold', async () => {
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
      FLOOR_PLAN_SEATS,
      SEAT_BY_ID,
      SEAT_GROUPS,
      isValidSeatId,
      normalizeSeatIds,
      formatSeatSelection,
      summarizeTableGroup,
      timesOverlap,
    } = await import('../lib/floor-plan.ts');
    const { reservationSchema, reservationTableSchema } = await import('../lib/validation.ts');
    const { isAlcoholicCategory, formatBarDisplayBadge } = await import('../lib/bar.ts');
    const { FLOOR_PLAN_ENABLED, RESERVATIONS_ENABLED } = await import('../lib/features.ts');

    // 1. 13 individual seats (4 at Table 1, 4 at Table 2, 5 at Bar Area)
    assert.equal(FLOOR_PLAN_SEATS.length, 13);
    assert.equal(FLOOR_PLAN_SEATS.length, SEAT_BY_ID.size);
    assert.deepEqual(SEAT_GROUPS.T1.seatIds, ['T1-1', 'T1-2', 'T1-3', 'T1-4']);
    assert.deepEqual(SEAT_GROUPS.T2.seatIds, ['T2-1', 'T2-2', 'T2-3', 'T2-4']);
    assert.deepEqual(SEAT_GROUPS.BAR.seatIds, ['BAR-1', 'BAR-2', 'BAR-3', 'BAR-4', 'BAR-5']);
    assert.equal(isValidSeatId('T1-1'), true);
    assert.equal(isValidSeatId('BAR-5'), true);
    assert.equal(isValidSeatId('INVALID-99'), false);
    assert.deepEqual(normalizeSeatIds(['BAR-2', 'T1-1', 'T1-1', 'INVALID']), ['T1-1', 'BAR-2']);
    assert.equal(formatSeatSelection(['T1-2', 'T1-1']), 'Table 1 (Seat 1, Seat 2)');
    assert.equal(formatSeatSelection(['BAR-1', 'BAR-3']), 'Bar Area (Seat 1, Seat 3)');
    assert.equal(formatSeatSelection([]), 'Best available');
    assert.equal(summarizeTableGroup(['T1-1', 'T1-2']), 'T1');
    assert.equal(summarizeTableGroup(['T1-1', 'BAR-1']), 'MIXED');

    // 2. Time overlap boundary (±90 min)
    assert.equal(timesOverlap('18:00', '18:00'), true);
    assert.equal(timesOverlap('18:00', '19:29'), true);
    assert.equal(timesOverlap('18:00', '19:30'), false);
    assert.equal(timesOverlap('18:00', '16:30'), false);

    // 3. Reservation schema backward compatibility + seat_ids validation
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
    assert.equal(reservationSchema.safeParse({ ...baseBooking, guests: 50 }).success, true);
    assert.equal(reservationSchema.safeParse({ ...baseBooking, guests: 51 }).success, false);
    assert.equal(reservationSchema.safeParse({ ...baseBooking, seat_ids: [] }).success, true);
    assert.equal(reservationSchema.safeParse({ ...baseBooking, seat_ids: ['T1-1', 'T1-2'] }).success, true);
    assert.equal(reservationSchema.safeParse({ ...baseBooking, seat_ids: ['BAD-1'] }).success, false);

    const uuid = '12345678-1234-4234-8234-123456789abc';
    assert.equal(reservationTableSchema.safeParse({ id: uuid, seat_ids: ['BAR-1', 'BAR-2'] }).success, true);
    assert.equal(reservationTableSchema.safeParse({ id: uuid, seat_ids: [] }).success, true);
    assert.equal(reservationTableSchema.safeParse({ id: uuid, seat_ids: ['BAD'] }).success, false);

    // 4. Alcoholic beverages never show a price
    for (const cat of ['Beers', 'Spirits & Digestifs', 'Signature Bar Drinks']) {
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

    // 7. Namche Bar sign has no icon SVG and FloorPlan has no 3D toggle
    const barSign = await fs.readFile(new URL('../components/NamcheBarSign.tsx', import.meta.url), 'utf8');
    assert.equal(/<svg/i.test(barSign), false, 'NamcheBarSign should not render an SVG icon');
    const floorPlan = await fs.readFile(new URL('../components/FloorPlan3D.tsx', import.meta.url), 'utf8');
    assert.equal(/\b3D\b|tilt3d/i.test(floorPlan), false, 'FloorPlan3D should not have 3D mode');

    // 8. Form-only reservations remain enabled while interactive floor plan is hidden
    assert.equal(RESERVATIONS_ENABLED, true);
    assert.equal(FLOOR_PLAN_ENABLED, false);
    for (const file of [
      'components/ReservationForm.tsx',
      'components/AdminDashboard.tsx',
      'app/api/reservations/route.ts',
      'app/api/reservations/tables/route.ts',
      'app/api/admin/reservations/table/route.ts',
    ]) {
      const content = await fs.readFile(new URL('../' + file, import.meta.url), 'utf8');
      assert.match(content, /FLOOR_PLAN_ENABLED/, `Expected ${file} to gate on FLOOR_PLAN_ENABLED`);
    }

    // 9. Tap Beer & Local Breweries renders the 4-photo multi-drink collage and photo-free list
    const barExplorer = await fs.readFile(new URL('../components/NamcheBarExplorer.tsx', import.meta.url), 'utf8');
    assert.match(barExplorer, /TAP_BEER_COLLAGE/);
    assert.match(barExplorer, /bar-collage-namche-drinks-v2/);
    assert.match(barExplorer, /beerList/);

    // 10. Privacy page removes Storage and access and includes promotional email notice on Privacy & Booking form
    const privacyPage = await fs.readFile(new URL('../app/privacy/page.tsx', import.meta.url), 'utf8');
    assert.equal(privacyPage.includes('Storage and access'), false);
    assert.equal(privacyPage.includes('Neon database'), false);
    assert.match(privacyPage, /promotional emails/i);
    const reservationForm = await fs.readFile(new URL('../components/ReservationForm.tsx', import.meta.url), 'utf8');
    assert.match(reservationForm, /promotional emails/i);
  } finally {
    hook.deregister();
  }
});
