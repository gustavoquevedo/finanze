import { describe, expect, it } from "vitest";
import { expectedTransactions, nextOccurrence, occurrencesBetween, planRecurringGeneration, scheduledTotals } from "./recurring";
import type { Recurring } from "./types";

const rule = (o: Partial<Recurring> = {}): Recurring => ({
  id: "r1",
  accountId: null,
  concept: "Alquiler",
  amount: 95000,
  type: "ingreso",
  categoryId: "rent",
  propertyId: "flat1",
  frequency: "mensual",
  day: 1,
  startDate: "2026-01-01",
  endDate: null,
  generatedUntil: null, position: 0,
  kind: "fijo",
  mortgage: null,
  ...o,
});

describe("occurrencesBetween", () => {
  it("monthly, clamping the day to the end of the month", () => {
    const r = rule({ day: 31, startDate: "2026-01-31" });
    expect(occurrencesBetween(r, null, "2026-04-30")).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  });

  it("yearly on the start date's month (IBI 1 March / 1 July)", () => {
    const first = rule({ frequency: "anual", startDate: "2025-03-01" });
    const second = rule({ frequency: "anual", startDate: "2025-07-01" });
    expect(occurrencesBetween(first, null, "2027-12-31")).toEqual(["2025-03-01", "2026-03-01", "2027-03-01"]);
    expect(occurrencesBetween(second, "2025-07-01", "2026-12-31")).toEqual(["2026-07-01"]);
  });

  it("quarterly from the start month", () => {
    const r = rule({ frequency: "trimestral", day: 15, startDate: "2026-02-15" });
    expect(occurrencesBetween(r, null, "2026-12-31")).toEqual(["2026-02-15", "2026-05-15", "2026-08-15", "2026-11-15"]);
  });

  it("respects start day, end date and `after`", () => {
    const r = rule({ day: 4, startDate: "2026-01-10", endDate: "2026-05-03" });
    expect(occurrencesBetween(r, null, "2026-12-31")).toEqual(["2026-02-04", "2026-03-04", "2026-04-04"]);
    expect(occurrencesBetween(r, "2026-03-04", "2026-12-31")).toEqual(["2026-04-04"]);
  });

  it("skips quickly over many past years", () => {
    const r = rule({ frequency: "trimestral", startDate: "1990-01-01" });
    expect(occurrencesBetween(r, "2026-02-01", "2026-07-31")).toEqual(["2026-04-01", "2026-07-01"]);
  });
});

describe("nextOccurrence", () => {
  it("finds the next date, or null when ended", () => {
    expect(nextOccurrence(rule({ frequency: "anual", startDate: "2025-03-01" }), "2026-11-04")).toBe("2027-03-01");
    expect(nextOccurrence(rule({ day: 4 }), "2026-11-04")).toBe("2026-12-04");
    expect(nextOccurrence(rule({ endDate: "2026-06-30" }), "2026-11-04")).toBeNull();
  });
});

describe("planRecurringGeneration", () => {
  it("creates pending transactions for due occurrences up to today", () => {
    const plan = planRecurringGeneration([rule({ day: 4, startDate: "2026-09-04" })], "2026-11-04");
    expect(plan.transactions.map((t) => t.date)).toEqual(["2026-09-04", "2026-10-04", "2026-11-04"]);
    expect(plan.transactions[0]).toMatchObject({ confirmed: false, recurringId: "r1", amount: 95000, type: "ingreso" });
    expect(plan.generatedUntil.get("r1")).toBe("2026-11-04");
  });

  it("does not generate again what was already generated", () => {
    const r = rule({ day: 4, startDate: "2026-09-04", generatedUntil: "2026-10-04" });
    expect(planRecurringGeneration([r], "2026-11-04").transactions.map((t) => t.date)).toEqual(["2026-11-04"]);
    expect(planRecurringGeneration([{ ...r, generatedUntil: "2026-11-04" }], "2026-11-04").transactions).toEqual([]);
  });

  it("does not create future occurrences", () => {
    expect(planRecurringGeneration([rule({ startDate: "2026-12-01" })], "2026-11-04").transactions).toEqual([]);
  });
});

describe("mortgage recurrings", () => {
  const mortgage = rule({
    kind: "hipoteca",
    concept: "Hipoteca Centro",
    amount: 56283,
    type: "gasto",
    categoryId: "interest",
    frequency: "mensual",
    day: 2,
    startDate: "2019-04-02",
    endDate: "2044-03-02",
    mortgage: { principal: 12000000, annualRate: 2.9, installments: 300, interestMethod: "mensual", principalCategoryId: "capital", adjustments: [] },
  });

  it("generates interest and principal for each due installment", () => {
    const plan = planRecurringGeneration([{ ...mortgage, generatedUntil: "2026-09-30" }], "2026-11-04");
    expect(plan.transactions.map((t) => [t.date, t.categoryId, t.concept])).toEqual([
      ["2026-10-02", "interest", "Hipoteca Centro · intereses cuota 91/300"],
      ["2026-10-02", "capital", "Hipoteca Centro · capital cuota 91/300"],
      ["2026-11-02", "interest", "Hipoteca Centro · intereses cuota 92/300"],
      ["2026-11-02", "capital", "Hipoteca Centro · capital cuota 92/300"],
    ]);
    const [i, c] = plan.transactions;
    expect(i.amount + c.amount).toBe(56283);
    expect(plan.transactions.every((t) => t.type === "gasto" && !t.confirmed)).toBe(true);
  });

  it("backfills every past installment when created without generatedUntil", () => {
    expect(planRecurringGeneration([mortgage], "2026-11-04").transactions).toHaveLength(92 * 2);
  });

  it("uses the adjusted schedule for future installments", () => {
    const adjusted = { ...mortgage, generatedUntil: "2026-09-30", mortgage: { ...mortgage.mortgage!, adjustments: [{ date: "2026-09-15", balance: 9000000, payment: null }] } };
    const [interest] = planRecurringGeneration([adjusted], "2026-10-02").transactions;
    expect(interest.amount).toBe(Math.round((9000000 * 0.029) / 12));
  });
});

describe("scheduledTotals", () => {
  it("adds what is due in a month or year, past and future, respecting start and end", () => {
    const rules = [
      rule({ startDate: "2026-01-01" }), // rent 950, day 1
      rule({ id: "ibi", type: "gasto", amount: 10000, frequency: "trimestral", startDate: "2026-12-01" }), // Mar, Jun, Sep, Dec
      rule({ id: "sub", type: "gasto", amount: 1000, day: 31, startDate: "2027-02-28", endDate: "2027-04-30" }), // Feb, Mar, Apr
      rule({
        id: "m", kind: "hipoteca", type: "gasto", amount: 10000, day: 15, startDate: "2027-01-15", endDate: "2027-12-15",
        mortgage: { principal: 120000, annualRate: 0, installments: 12, interestMethod: "mensual", principalCategoryId: "c", adjustments: [] },
      }),
    ];
    expect(scheduledTotals(rules, "2027-01-01", "2027-01-31")).toEqual({ income: 95000, expense: 10000, net: 85000 });
    expect(scheduledTotals(rules, "2027-01-01", "2027-12-31")).toEqual({
      income: 95000 * 12, expense: 40000 + 3000 + 120000, net: 95000 * 12 - 163000,
    });
  });
});

describe("expectedTransactions", () => {
  it("is what is left of the period, without what is already generated, newest first", () => {
    const rules = [
      rule({ id: "today", day: 10, startDate: "2026-01-10" }),
      rule({ id: "soon", day: 15, startDate: "2026-01-15" }),
      rule({ id: "last", day: 31, startDate: "2026-01-31" }),
      rule({ id: "done", day: 20, startDate: "2026-01-20", generatedUntil: "2026-11-25" }),
      rule({ id: "ended", day: 20, startDate: "2026-01-20", endDate: "2026-10-20" }),
      rule({ id: "yearly", day: 20, startDate: "2026-03-20", frequency: "anual" }),
    ];
    const list = expectedTransactions(rules, "2026-11-10", "2026-11-30", () => "acc");
    expect(list.map((t) => [t.recurringId, t.date])).toEqual([["last", "2026-11-30"], ["soon", "2026-11-15"]]);
    expect(list[0]).toMatchObject({ amount: 95000, accountId: "acc", propertyId: "flat1" });
  });

  it("with the movements generated by today, adds up to the whole month", () => {
    const rules = [
      rule({ id: "a" }),
      rule({
        id: "m", kind: "hipoteca", type: "gasto", categoryId: "int", day: 20, startDate: "2026-01-20", endDate: "2026-12-20",
        mortgage: { principal: 1200000, annualRate: 3, installments: 12, interestMethod: "mensual", principalCategoryId: "cap", adjustments: [] },
      }),
    ].map((r) => ({ ...r, generatedUntil: "2026-10-31" }));
    const until = "2026-11-10";
    const sum = (l: { amount: number; type: string }[], type: string) => l.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);
    const all = [...planRecurringGeneration(rules, until).transactions, ...expectedTransactions(rules, until, "2026-11-30")];
    expect(all.filter((t) => t.recurringId === "m").map((t) => t.categoryId)).toEqual(["int", "cap"]);
    const month = scheduledTotals(rules, "2026-11-01", "2026-11-30");
    expect([sum(all, "ingreso"), sum(all, "gasto")]).toEqual([month.income, month.expense]);
  });
});
