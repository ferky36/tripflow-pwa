import type { DiscountType, Expense, ExpenseItem, LangCode, Member } from '../types/models';

export interface MemberBalance {
  member: Member;
  paid: number;
  share: number;
  net: number; // positive = owed money, negative = owes money
}

export interface Settlement {
  from: Member;
  to: Member;
  amount: number;
}

export interface ItemizedTotals {
  grossSubtotal: number;
  itemDiscountsTotal: number;
  subtotal: number; // after per-item discounts
  discount: number; // global bill discount
  serviceAmount: number;
  taxAmount: number;
  grandTotal: number;
  memberShares: Map<number, number>;
}

function calcDiscountRp(base: number, type: DiscountType = 'amount', value = 0): number {
  const num = Math.max(0, Number(value) || 0);
  if (num <= 0 || base <= 0) return 0;
  if (type === 'percent') {
    return Math.round((base * Math.min(100, num)) / 100);
  }
  return Math.min(base, Math.round(num));
}

/**
 * Smartly converts a discount value when toggling between 'amount' (Rp) and 'percent' (%).
 */
export function convertDiscountValue(
  baseAmount: number,
  fromType: DiscountType,
  currentValue: number,
  toType: DiscountType
): number {
  if (fromType === toType) return currentValue;
  const val = Math.max(0, Number(currentValue) || 0);
  const base = Math.max(0, Number(baseAmount) || 0);
  if (val <= 0 || base <= 0) return 0;

  if (toType === 'percent') {
    return Number(Math.min(100, (val / base) * 100).toFixed(2));
  }
  return Math.round((base * Math.min(100, val)) / 100);
}

/**
 * Computes itemized bill totals with per-item discounts (Rp or %),
 * proportional global discount (Rp or %), service charge, tax,
 * and integer rupiah rounding reconciliation so sum(memberShares) === grandTotal.
 */
export function computeItemizedTotals(
  items: ExpenseItem[],
  taxPercent = 0,
  servicePercent = 0,
  discountValue = 0,
  validMemberIds?: Set<number>,
  discountType: DiscountType = 'amount'
): ItemizedTotals {
  const rawMemberSubtotals = new Map<number, number>();
  let grossSubtotal = 0;
  let itemDiscountsTotal = 0;
  let subtotal = 0;

  for (const item of items) {
    const price = Math.max(0, Number(item.price) || 0);
    if (price <= 0) continue;
    const assigned = validMemberIds
      ? item.memberIds.filter((id) => validMemberIds.has(id))
      : item.memberIds;
    if (assigned.length === 0) continue;

    const itemDisc = calcDiscountRp(price, item.discountType ?? 'amount', item.discountValue ?? 0);
    const netPrice = Math.max(0, price - itemDisc);

    grossSubtotal += price;
    itemDiscountsTotal += itemDisc;
    subtotal += netPrice;

    const perPerson = netPrice / assigned.length;
    for (const id of assigned) {
      rawMemberSubtotals.set(id, (rawMemberSubtotals.get(id) ?? 0) + perPerson);
    }
  }

  const discount = calcDiscountRp(subtotal, discountType, discountValue);
  const afterDiscount = Math.max(0, subtotal - discount);
  const serviceRate = Math.max(0, Number(servicePercent) || 0) / 100;
  const taxRate = Math.max(0, Number(taxPercent) || 0) / 100;

  const serviceAmount = Math.round(afterDiscount * serviceRate);
  const taxAmount = Math.round((afterDiscount + serviceAmount) * taxRate);
  const grandTotal = Math.round(afterDiscount + serviceAmount + taxAmount);

  const memberShares = new Map<number, number>();
  if (subtotal > 0 && grandTotal > 0 && rawMemberSubtotals.size > 0) {
    const entries = Array.from(rawMemberSubtotals.entries()).map(([id, sub]) => {
      const exact = (sub / subtotal) * grandTotal;
      const floored = Math.floor(exact);
      return { id, floored, remainder: exact - floored };
    });

    const allocated = entries.reduce((sum, e) => sum + e.floored, 0);
    let diff = grandTotal - allocated;

    const sortedByRem = [...entries].sort((a, b) => b.remainder - a.remainder);
    let idx = 0;
    while (diff > 0 && sortedByRem.length > 0) {
      sortedByRem[idx % sortedByRem.length].floored += 1;
      diff -= 1;
      idx += 1;
    }

    for (const entry of entries) {
      memberShares.set(entry.id, entry.floored);
    }
  }

  return {
    grossSubtotal,
    itemDiscountsTotal,
    subtotal,
    discount,
    serviceAmount,
    taxAmount,
    grandTotal,
    memberShares,
  };
}

export function calculateSplitBill(
  members: Member[],
  expenses: Expense[]
): { balances: MemberBalance[]; settlements: Settlement[] } {
  const paidMap = new Map<number, number>();
  const shareMap = new Map<number, number>();
  const validMemberIds = new Set<number>();

  members.forEach((m) => {
    if (m.id !== undefined) {
      paidMap.set(m.id, 0);
      shareMap.set(m.id, 0);
      validMemberIds.add(m.id);
    }
  });

  expenses.forEach((exp) => {
    if (exp.amount <= 0) return;

    if (paidMap.has(exp.paidByMemberId)) {
      paidMap.set(exp.paidByMemberId, (paidMap.get(exp.paidByMemberId) ?? 0) + exp.amount);
    }

    if (exp.splitMode === 'itemized' && exp.items && exp.items.length > 0) {
      const discType = exp.discountType ?? 'amount';
      const discVal = exp.discountValue ?? exp.discountAmount ?? 0;
      const { memberShares } = computeItemizedTotals(
        exp.items,
        exp.taxPercent ?? 0,
        exp.servicePercent ?? 0,
        discVal,
        validMemberIds,
        discType
      );
      if (memberShares.size > 0) {
        memberShares.forEach((share, id) => {
          shareMap.set(id, (shareMap.get(id) ?? 0) + share);
        });
        return;
      }
    }

    if (exp.splitMode === 'exact' && exp.exactShares) {
      const entries = Object.entries(exp.exactShares)
        .map(([k, v]) => [Number(k), Math.max(0, Number(v) || 0)] as const)
        .filter(([id, v]) => validMemberIds.has(id) && v > 0);
      if (entries.length > 0) {
        for (const [id, share] of entries) {
          shareMap.set(id, (shareMap.get(id) ?? 0) + share);
        }
        return;
      }
    }

    // Default: equal split
    const validSplit = exp.splitAmongMemberIds.filter((id) => validMemberIds.has(id));
    if (validSplit.length === 0) return;
    const perPerson = exp.amount / validSplit.length;
    validSplit.forEach((id) => {
      shareMap.set(id, (shareMap.get(id) ?? 0) + perPerson);
    });
  });

  const balances: MemberBalance[] = members.map((member) => {
    const id = member.id ?? -1;
    const paid = paidMap.get(id) ?? 0;
    const share = shareMap.get(id) ?? 0;
    return { member, paid, share, net: Math.round(paid - share) };
  });

  // Greedy minimum-cash-flow settlement
  const debtors = balances
    .filter((b) => b.net < -100)
    .map((b) => ({ member: b.member, amount: Math.abs(b.net) }))
    .sort((a, b) => b.amount - a.amount);

  const creditors = balances
    .filter((b) => b.net > 100)
    .map((b) => ({ member: b.member, amount: b.net }))
    .sort((a, b) => b.amount - a.amount);

  const settlements: Settlement[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount);
    if (pay > 100) {
      settlements.push({
        from: debtors[i].member,
        to: creditors[j].member,
        amount: Math.round(pay),
      });
    }
    debtors[i].amount -= pay;
    creditors[j].amount -= pay;
    if (debtors[i].amount <= 100) i++;
    if (creditors[j].amount <= 100) j++;
  }

  return { balances, settlements };
}

export function buildWhatsAppSettlementText(
  tripName: string,
  settlements: Settlement[],
  formatMoney: (idr: number) => string,
  lang: LangCode
): string {
  const header =
    lang === 'id'
      ? `Ringkasan Split Bill — ${tripName}`
      : `Split Bill Summary — ${tripName}`;

  if (settlements.length === 0) {
    return `${header}\n\n${
      lang === 'id' ? 'Semua pengeluaran grup sudah impas!' : 'Everyone is settled up!'
    }`;
  }

  const lines = settlements.map(
    (s, idx) => `${idx + 1}. ${s.from.name} → ${s.to.name}: ${formatMoney(s.amount)}`
  );
  const footer =
    lang === 'id'
      ? 'Dikirim dari TripFlow (Offline Travel Planner)'
      : 'Sent from TripFlow (Offline Travel Planner)';

  return `${header}\n\n${lines.join('\n')}\n\n${footer}`;
}
