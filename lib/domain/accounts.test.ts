import { describe, expect, it } from "vitest";
import { estimateBalance, existingToRelink, sectionAccountId, validateTransferForm } from "./accounts";
import type { Asset, AssetSnapshot, Property, Transaction, Transfer } from "./types";

const tx = (id: string, date: string, amount: number, o: Partial<Transaction> = {}): Transaction => ({
  id, date, amount, type: "gasto", categoryId: "c", propertyId: "flat", concept: "", recurringId: null, confirmed: true, accountId: "a", ...o,
});
const snap = (date: string, value: number): AssetSnapshot => ({ id: date, assetId: "a", date, value, purchaseValue: null, fiscalCost: null });
const transfer = (from: string, to: string, amount: number): Transfer => ({ id: from + to, date: "2027-01-08", amount, fromAccountId: from, toAccountId: to, concept: "" });

const input = {
  snapshots: [snap("2026-12-31", 300000), snap("2026-11-30", 100000)],
  transactions: [
    tx("same-day", "2026-12-31", 5000), // already in the balance of that day
    tx("rent", "2027-01-01", 90000, { type: "ingreso" }),
    tx("bills", "2027-01-05", 65000, { confirmed: false }),
    tx("other-account", "2027-01-05", 7777, { accountId: "b" }),
    tx("no-account", "2027-01-05", 8888, { accountId: null }),
    tx("later", "2027-01-20", 1000),
  ],
  transfers: [transfer("b", "a", 20000), transfer("a", "b", 5000)],
};

describe("estimateBalance", () => {
  it("adds what moved since the last balance, pending and transfers included", () => {
    const e = estimateBalance("a", input, "2027-01-10")!;
    expect(e.base.date).toBe("2026-12-31");
    expect([e.income, e.outgoings, e.estimate]).toEqual([110000, 70000, 340000]);
    expect(e.entries.map((x) => x.date)).toEqual(["2027-01-08", "2027-01-08", "2027-01-05", "2027-01-01"]);
  });

  it("compares a recorded balance with the one before", () => {
    const snapshots = [...input.snapshots, snap("2027-01-10", 333000)];
    expect(estimateBalance("a", { ...input, snapshots }, "2027-01-10")!.estimate).toBe(333000);
    expect(estimateBalance("a", { ...input, snapshots }, "2027-01-10", true)!.estimate).toBe(340000);
  });

  it("needs a balance to start from", () => {
    expect(estimateBalance("a", input, "2026-11-29")).toBeNull();
    expect(estimateBalance("b", input, "2027-01-10")).toBeNull();
  });
});

describe("section accounts", () => {
  it("takes the section's account, or the personal one", () => {
    const assets = [{ id: "a", kind: "efectivo", personalDefault: false }, { id: "b", kind: "efectivo", personalDefault: true }] as Asset[];
    const properties = [{ id: "flat", accountId: "a" }, { id: "car", accountId: null }] as Property[];
    expect(["flat", "car", null].map((id) => sectionAccountId(id, properties, assets))).toEqual(["a", null, "b"]);
  });

  it("relinks movements without account or in the previous one, not those moved by hand", () => {
    const list = [
      tx("none", "2026-01-01", 1, { accountId: null }), tx("old", "2026-01-01", 1), tx("hand", "2026-01-01", 1, { accountId: "x" }),
      tx("new", "2026-01-01", 1, { accountId: "b" }), tx("personal", "2026-01-01", 1, { accountId: null, propertyId: null }),
    ];
    expect(existingToRelink(list, "flat", "a", "b").map((t) => t.id)).toEqual(["none", "old"]);
  });
});

describe("validateTransferForm", () => {
  const form = { date: "2027-01-08", amount: "250,50", fromAccountId: "a", toAccountId: "b", concept: " x " };
  it("accepts a transfer between two accounts", () => {
    expect(validateTransferForm(form)).toEqual({ ok: true, value: { ...form, amount: 25050, concept: "x" } });
  });
  it("rejects the same account, missing accounts and bad amounts", () => {
    expect(validateTransferForm({ ...form, toAccountId: "a" })).toMatchObject({ ok: false, errors: { toAccountId: expect.any(String) } });
    expect(validateTransferForm({ ...form, fromAccountId: "", amount: "0" })).toMatchObject({
      ok: false, errors: { fromAccountId: expect.any(String), amount: expect.any(String) },
    });
  });
});
