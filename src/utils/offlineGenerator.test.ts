import { describe, expect, it } from 'vitest';
import { estimateBudgetTarget, generateOfflineItinerary } from './offlineGenerator';

describe('offlineGenerator', () => {
  it('generates relaxed 2-slot schedule for Santai & Healing and 3-slot for Eksplorasi & Kuliner', () => {
    const healing = generateOfflineItinerary('Garut', 3, 2, 'Santai & Healing');
    const explore = generateOfflineItinerary('Garut', 3, 2, 'Eksplorasi & Kuliner');

    expect(healing.activities).toHaveLength(6);
    expect(explore.activities).toHaveLength(7 + 2); // 3 days * 3 slots = 9
    expect(healing.activities[0].time).toBe('10:00');
    expect(explore.activities[0].time).toBe('09:00');
    expect(healing.activities[0].lat).toBeDefined();
  });

  it('produces different ordering when variationSeed changes', () => {
    const first = generateOfflineItinerary('Bali', 2, 2, 'Eksplorasi & Kuliner', 0);
    const second = generateOfflineItinerary('Bali', 2, 2, 'Eksplorasi & Kuliner', 1);

    expect(first.activities[0].title).not.toBe(second.activities[0].title);
  });

  it('adds international essentials for international destinations and family gear for family style', () => {
    const tokyoFamily = generateOfflineItinerary('Tokyo', 4, 3, 'Keluarga & Anak');
    const texts = tokyoFamily.packingItems.map((p) => p.text);

    expect(texts.some((t) => t.includes('Paspor'))).toBe(true);
    expect(texts.some((t) => t.includes('Adapter'))).toBe(true);
    expect(texts.some((t) => t.includes('Anak'))).toBe(true);
  });

  it('recalculates budget target cleanly when activities change', () => {
    const plan = generateOfflineItinerary('Bandung', 2, 2, 'Hemat / Backpacker');
    const reduced = estimateBudgetTarget(plan.activities.slice(0, 2), 2, 'Hemat / Backpacker', 2);

    expect(plan.budgetBreakdown.accommodation).toBeGreaterThan(0);
    expect(plan.budgetBreakdown.transport).toBeGreaterThan(0);
    expect(reduced).toBeGreaterThanOrEqual(1000000);
    expect(reduced).toBeLessThanOrEqual(plan.budgetTarget);
  });
});
