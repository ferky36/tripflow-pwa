import { describe, expect, it } from 'vitest';
import {
  buildWhatsAppSettlementText,
  calculateSplitBill,
  computeItemizedTotals,
  convertDiscountValue,
} from './splitBill';
import type { Expense, Member } from '../types/models';

const members: Member[] = [
  { id: 1, tripId: 1, name: 'Andi', color: '#0D9488' },
  { id: 2, tripId: 1, name: 'Budi', color: '#EA580C' },
  { id: 3, tripId: 1, name: 'Citra', color: '#0284C7' },
];

describe('calculateSplitBill', () => {
  it('computes equal split balances and minimal settlements', () => {
    const expenses: Expense[] = [
      {
        id: 10,
        tripId: 1,
        title: 'Villa',
        category: 'Akomodasi',
        amount: 900000,
        paidByMemberId: 1,
        splitAmongMemberIds: [1, 2, 3],
        date: '2026-12-28',
      },
    ];

    const { balances, settlements } = calculateSplitBill(members, expenses);
    expect(balances.find((b) => b.member.id === 1)?.net).toBe(600000);
    expect(balances.find((b) => b.member.id === 2)?.net).toBe(-300000);
    expect(balances.find((b) => b.member.id === 3)?.net).toBe(-300000);
    expect(settlements).toHaveLength(2);
    expect(settlements.every((s) => s.to.id === 1 && s.amount === 300000)).toBe(true);
  });

  it('supports exact custom amounts per member', () => {
    const expenses: Expense[] = [
      {
        id: 12,
        tripId: 1,
        title: 'Kamar Beda Tipe',
        category: 'Akomodasi',
        amount: 1000000,
        paidByMemberId: 1,
        splitAmongMemberIds: [1, 2, 3],
        splitMode: 'exact',
        exactShares: { 1: 500000, 2: 300000, 3: 200000 },
        date: '2026-12-28',
      },
    ];

    const { balances } = calculateSplitBill(members, expenses);
    expect(balances.find((b) => b.member.id === 1)?.net).toBe(500000);
    expect(balances.find((b) => b.member.id === 2)?.net).toBe(-300000);
    expect(balances.find((b) => b.member.id === 3)?.net).toBe(-200000);
  });

  it('computes itemized split with proportional tax, service, discount, and exact rounding', () => {
    const result = computeItemizedTotals(
      [
        { id: 'a', name: 'Steak', price: 200000, memberIds: [1] },
        { id: 'b', name: 'Pasta', price: 100000, memberIds: [2] },
        { id: 'c', name: 'Sharing Pizza', price: 100000, memberIds: [1, 2, 3] },
      ],
      10, // tax 10%
      5, // service 5%
      40000 // discount Rp 40.000
    );

    // Subtotal 400,000 - 40,000 = 360,000; service 5% = 18,000; tax 10% of 378,000 = 37,800 -> grandTotal = 415,800
    expect(result.subtotal).toBe(400000);
    expect(result.grandTotal).toBe(415800);

    const sumShares = Array.from(result.memberShares.values()).reduce((a, b) => a + b, 0);
    expect(sumShares).toBe(result.grandTotal);
    expect(result.memberShares.get(1)!).toBeGreaterThan(result.memberShares.get(2)!);
    expect(result.memberShares.get(2)!).toBeGreaterThan(result.memberShares.get(3)!);
  });

  it('supports per-item discounts (Rp and %) plus global percentage discount', () => {
    const result = computeItemizedTotals(
      [
        // 50,000 - 20% (10,000) = 40,000 for member 1
        { id: '1', name: 'Nasi Goreng', price: 50000, discountType: 'percent', discountValue: 20, memberIds: [1] },
        // 20,000 - Rp 5,000 = 15,000 for member 2
        { id: '2', name: 'Es Teh', price: 20000, discountType: 'amount', discountValue: 5000, memberIds: [2] },
      ],
      10, // tax 10%
      0, // service 0%
      10, // global 10% discount on 55,000 = 5,500 -> afterDiscount = 49,500 -> tax 10% = 4,950 -> grandTotal = 54,450
      undefined,
      'percent'
    );

    expect(result.grossSubtotal).toBe(70000);
    expect(result.itemDiscountsTotal).toBe(15000);
    expect(result.subtotal).toBe(55000);
    expect(result.discount).toBe(5500);
    expect(result.grandTotal).toBe(54450);

    const sum = (result.memberShares.get(1) ?? 0) + (result.memberShares.get(2) ?? 0);
    expect(sum).toBe(54450);
    // Member 1's net (40k) vs Member 2's net (15k) => ratio 40/55 vs 15/55
    expect(result.memberShares.get(1)).toBe(39600);
    expect(result.memberShares.get(2)).toBe(14850);
  });

  it('ignores zero or negative expenses cleanly', () => {
    const { balances, settlements } = calculateSplitBill(members, [
      {
        id: 11,
        tripId: 1,
        title: 'Free',
        category: 'Lainnya',
        amount: 0,
        paidByMemberId: 1,
        splitAmongMemberIds: [1, 2, 3],
        date: '2026-12-28',
      },
    ]);

    expect(balances.every((b) => b.net === 0)).toBe(true);
    expect(settlements).toHaveLength(0);
  });

  it('formats WhatsApp settlement message cleanly', () => {
    const text = buildWhatsAppSettlementText(
      'Bali 3H',
      [{ from: members[1], to: members[0], amount: 250000 }],
      (n) => `Rp ${n.toLocaleString('id-ID')}`,
      'id'
    );
    expect(text).toContain('Bali 3H');
    expect(text).toContain('Budi → Andi');
  });

  it('auto-converts discount smoothly between Rp and %', () => {
    expect(convertDiscountValue(50000, 'amount', 10000, 'percent')).toBe(20);
    expect(convertDiscountValue(50000, 'percent', 20, 'amount')).toBe(10000);
    expect(convertDiscountValue(0, 'amount', 10000, 'percent')).toBe(0);
  });
});
