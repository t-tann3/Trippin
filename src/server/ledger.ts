import type { Balance, Suggestion, Trip } from "./types";

export function computeBalances(trip: Trip): Balance[] {
  const nets = new Map<string, number>(trip.members.map((member) => [member.id, 0]));

  for (const expense of trip.expenses) {
    const people = expense.splitAmong.length;
    if (people === 0) continue;

    const share = Math.floor(expense.amountCents / people);
    const remainder = expense.amountCents - share * people;

    nets.set(expense.paidBy, (nets.get(expense.paidBy) ?? 0) + expense.amountCents);
    expense.splitAmong.forEach((memberId, index) => {
      const portion = share + (index < remainder ? 1 : 0);
      nets.set(memberId, (nets.get(memberId) ?? 0) - portion);
    });
  }

  for (const settlement of trip.settlements) {
    nets.set(settlement.from, (nets.get(settlement.from) ?? 0) + settlement.amountCents);
    nets.set(settlement.to, (nets.get(settlement.to) ?? 0) - settlement.amountCents);
  }

  return trip.members.map((member) => ({
    memberId: member.id,
    name: member.name,
    netCents: nets.get(member.id) ?? 0,
  }));
}

export function openCents(balances: Balance[]): number {
  return balances.reduce((sum, balance) => sum + (balance.netCents < 0 ? -balance.netCents : 0), 0);
}

export function simplifyBalances(balances: Balance[]): Suggestion[] {
  const debtors = balances
    .filter((balance) => balance.netCents < 0)
    .map((balance) => ({ id: balance.memberId, cents: -balance.netCents }))
    .sort((a, b) => b.cents - a.cents);

  const creditors = balances
    .filter((balance) => balance.netCents > 0)
    .map((balance) => ({ id: balance.memberId, cents: balance.netCents }))
    .sort((a, b) => b.cents - a.cents);

  const suggestions: Suggestion[] = [];
  let debtorIndex = 0;
  let creditorIndex = 0;

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const amountCents = Math.min(debtors[debtorIndex].cents, creditors[creditorIndex].cents);
    if (amountCents > 0) {
      suggestions.push({
        fromId: debtors[debtorIndex].id,
        toId: creditors[creditorIndex].id,
        amountCents,
      });
    }
    debtors[debtorIndex].cents -= amountCents;
    creditors[creditorIndex].cents -= amountCents;
    if (debtors[debtorIndex].cents === 0) debtorIndex += 1;
    if (creditors[creditorIndex].cents === 0) creditorIndex += 1;
  }

  return suggestions;
}
