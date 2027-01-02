import { addMonths, dayInMonth } from "./dates";
import { mortgagePlan, type DatedInstallment } from "./mortgage";
import type { Cents, Frequency, Id, IsoDate, Recurring, Transaction } from "./types";

export const FREQUENCY_MONTHS: Record<Frequency, number> = { mensual: 1, trimestral: 3, anual: 12 };

type Schedule = Pick<Recurring, "frequency" | "day" | "startDate" | "endDate">;

/**
 * Occurrence dates of a rule with `after < date <= until` (`after` null = from the start).
 * Months are counted from the start date's month in steps of the frequency.
 */
export function occurrencesBetween(r: Schedule, after: IsoDate | null, until: IsoDate): IsoDate[] {
  const step = FREQUENCY_MONTHS[r.frequency];
  const last = r.endDate && r.endDate < until ? r.endDate : until;
  const result: IsoDate[] = [];
  let month = r.startDate.slice(0, 7);
  // Skip ahead to (roughly) `after` so old rules don't loop over every past month.
  if (after && after.slice(0, 7) > month) {
    const gap = monthDiff(month, after.slice(0, 7));
    month = addMonths(month, Math.floor(gap / step) * step);
  }
  while (month <= last.slice(0, 7)) {
    const date = dayInMonth(month, r.day);
    if (date >= r.startDate && date <= last && (!after || date > after)) result.push(date);
    month = addMonths(month, step);
  }
  return result;
}

/** First occurrence strictly after `after`, or `null` if the rule has ended. */
export function nextOccurrence(r: Schedule, after: IsoDate): IsoDate | null {
  const horizon = `${Number(after.slice(0, 4)) + 2}${after.slice(4)}`;
  return occurrencesBetween(r, after, horizon)[0] ?? null;
}

/** Dated schedule of a mortgage recurring (empty for fixed ones). */
export function planOf(r: Recurring): DatedInstallment[] {
  if (r.kind !== "hipoteca" || !r.mortgage) return [];
  return mortgagePlan({ ...r.mortgage, startDate: r.startDate, day: r.day });
}

type NewTransaction = Omit<Transaction, "id">;

/**
 * Transactions for one occurrence: one for a fixed rule, two (interest and principal) for a mortgage.
 * `plan` avoids recomputing the mortgage schedule for each date.
 */
export function occurrenceTransactions(
  r: Recurring,
  date: IsoDate,
  confirmed: boolean,
  plan: DatedInstallment[] = planOf(r),
  accountId: Id | null = r.accountId,
): NewTransaction[] {
  const base = { date, propertyId: r.propertyId, recurringId: r.id, confirmed, accountId, type: "gasto" as const };
  if (r.kind !== "hipoteca" || !r.mortgage) {
    return [{ ...base, amount: r.amount, type: r.type, categoryId: r.categoryId, concept: r.concept }];
  }
  const q = plan.find((x) => x.date === date);
  if (!q) return [];
  const result: NewTransaction[] = [];
  const label = `cuota ${q.number}/${q.of}`;
  if (q.interest > 0) result.push({ ...base, amount: q.interest, categoryId: r.categoryId, concept: `${r.concept} · intereses ${label}` });
  if (q.principal > 0) {
    result.push({ ...base, amount: q.principal, categoryId: r.mortgage.principalCategoryId, concept: `${r.concept} · capital ${label}` });
  }
  return result;
}

export interface GenerationPlan {
  /** New pending transactions, without id. */
  transactions: Omit<Transaction, "id">[];
  /** New `generatedUntil` for each rule that was processed. */
  generatedUntil: Map<string, IsoDate>;
}

/**
 * Pending transactions for every occurrence due by `today` that has not been generated yet.
 * Pure: the caller stores the result. `accountOf` gives the cash account of each rule's movements.
 */
export function planRecurringGeneration(
  recurrings: Recurring[],
  today: IsoDate,
  accountOf: (r: Recurring) => Id | null = (r) => r.accountId,
): GenerationPlan {
  const plan: GenerationPlan = { transactions: [], generatedUntil: new Map() };
  for (const r of recurrings) {
    if (r.generatedUntil && r.generatedUntil >= today) continue;
    const dates = occurrencesBetween(r, r.generatedUntil, today);
    const schedule = dates.length > 0 ? planOf(r) : [];
    for (const date of dates) plan.transactions.push(...occurrenceTransactions(r, date, false, schedule, accountOf(r)));
    plan.generatedUntil.set(r.id, today);
  }
  return plan;
}

/** A movement a rule will create later: it has no id yet. */
export type ExpectedTransaction = NewTransaction & { recurringId: Id };

/**
 * What the rules will still create after `today` and up to `until`, newest first. Starts where
 * generation ends, so nothing here exists already as a movement.
 */
export function expectedTransactions(
  recurrings: Recurring[],
  today: IsoDate,
  until: IsoDate,
  accountOf: (r: Recurring) => Id | null = (r) => r.accountId,
): ExpectedTransaction[] {
  const result: ExpectedTransaction[] = [];
  for (const r of recurrings) {
    const after = r.generatedUntil && r.generatedUntil > today ? r.generatedUntil : today;
    const dates = occurrencesBetween(r, after, until);
    const plan = dates.length > 0 ? planOf(r) : [];
    for (const date of dates) {
      for (const t of occurrenceTransactions(r, date, false, plan, accountOf(r))) result.push({ ...t, recurringId: r.id });
    }
  }
  return result.sort((a, b) => b.date.localeCompare(a.date));
}

function monthDiff(from: string, to: string): number {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

export interface RecurringTotals {
  income: Cents;
  expense: Cents;
  /** income − expense. */
  net: Cents;
}

/**
 * What the rules charge from `from` to `to` (both included), past and future. A mortgage counts
 * its whole installment (interest and principal). Uses the rules, not the transactions created.
 */
export function scheduledTotals(recurrings: Recurring[], from: IsoDate, to: IsoDate): RecurringTotals {
  let income = 0;
  let expense = 0;
  for (const r of recurrings) {
    let amount = 0;
    if (r.kind === "hipoteca") {
      for (const q of planOf(r)) if (q.date >= from && q.date <= to) amount += q.payment;
    } else {
      amount = r.amount * occurrencesBetween(r, null, to).filter((d) => d >= from).length;
    }
    if (r.type === "ingreso") income += amount;
    else expense += amount;
  }
  return { income, expense, net: income - expense };
}
