import type { Expense, Member } from '../types/models';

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

export function calculateSplitBill(
  members: Member[],
  expenses: Expense[]
): { balances: MemberBalance[]; settlements: Settlement[] } {
  const paidMap = new Map<number, number>();
  const shareMap = new Map<number, number>();

  members.forEach((m) => {
    if (m.id !== undefined) {
      paidMap.set(m.id, 0);
      shareMap.set(m.id, 0);
    }
  });

  expenses.forEach((exp) => {
    if (exp.amount <= 0) return;
    const validSplit = exp.splitAmongMemberIds.filter((id) => shareMap.has(id));
    if (validSplit.length === 0) return;

    if (paidMap.has(exp.paidByMemberId)) {
      paidMap.set(exp.paidByMemberId, (paidMap.get(exp.paidByMemberId) ?? 0) + exp.amount);
    }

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
