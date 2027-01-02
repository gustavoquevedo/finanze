import { beforeEach, describe, expect, it } from "vitest";
import type { Asset, Category, Property } from "@/lib/domain/types";
import { parseBackup, createBackup } from "./backup";
import { remapIds } from "./ids";
import { createSnapshotRepository, emptySnapshot, migrateSnapshot } from "./local";
import { mergeSnapshot } from "./merge";
import { ConstraintError, type Repository } from "./repository";
import { createSeedData } from "./seed";
import { createMemoryDb, createSupabaseStore } from "./supabase-store";

// Through the Supabase rows, so the mapping of the new columns and tables is covered too.
let repo: Repository;
let fresh: () => Repository;
let main: Asset, flats: Asset, flat: Property, ibi: Category;

beforeEach(async () => {
  const db = createMemoryDb();
  fresh = () => createSnapshotRepository(createSupabaseStore(db), { prepareReplace: remapIds });
  repo = fresh();
  const cash = (name: string) =>
    repo.createAsset({ name, kind: "efectivo", propertyId: null, assetTypeId: null, dailyUse: true, personalDefault: false, active: true });
  main = await cash("Principal");
  flats = await cash("Pisos");
  ibi = await repo.createCategory({ name: "IBI", type: "gasto", scope: "piso", deductible: true, notExpense: false, limitedDeduction: false, icon: null });
  flat = await repo.createProperty({
    kind: "inmueble", name: "Piso", address: "", purchaseDate: "2020-01-01", acquisitionPrice: 1, purchaseCosts: 0,
    cadastralValue: null, constructionPercentage: 60, accountId: flats.id, active: true,
  });
});

const rule = (accountId: string | null) =>
  repo.createRecurring({
    kind: "fijo", concept: "IBI", amount: 100, type: "gasto", categoryId: ibi.id, propertyId: flat.id, accountId, frequency: "mensual",
    day: 1, startDate: "2026-10-01", endDate: null, generatedUntil: null, mortgage: null,
  });
const tx = (accountId: string | null) =>
  repo.createTransaction({
    date: "2026-10-02", amount: 100, type: "gasto", categoryId: ibi.id, propertyId: flat.id, concept: "", recurringId: null, confirmed: true, accountId,
  });

describe("accounts", () => {
  it("automatic movements take the section's account, or the recurring's own", async () => {
    await rule(null);
    await repo.generateDueTransactions("2026-10-15");
    await repo.setSectionAccount(flat.id, main.id, false);
    await repo.generateDueTransactions("2026-11-15");
    const accounts = async () => (await fresh().listTransactions()).map((t) => t.accountId);
    // The one already created keeps its account.
    expect(await accounts()).toEqual([main.id, flats.id]);
    await rule(flats.id);
    await repo.generateDueTransactions("2026-11-15");
    expect((await accounts()).filter((a) => a === flats.id)).toHaveLength(3);
  });

  it("changes the existing movements only when asked", async () => {
    const [none, old, other] = [await tx(null), await tx(flats.id), await tx(main.id)];
    const third = await repo.createAsset({ name: "Otra", kind: "efectivo", propertyId: null, assetTypeId: null, dailyUse: true, personalDefault: false, active: true });
    expect(await repo.setSectionAccount(flat.id, third.id, true)).toBe(2);
    const at = async (id: string) => (await fresh().getTransaction(id))!.accountId;
    expect([await at(none.id), await at(old.id), await at(other.id)]).toEqual([third.id, third.id, main.id]);
    expect((await fresh().getProperty(flat.id))!.accountId).toBe(third.id);
  });

  it("has one personal account at most", async () => {
    await repo.setSectionAccount(null, main.id, false);
    await repo.setSectionAccount(null, flats.id, false);
    expect((await fresh().listAssets()).filter((a) => a.personalDefault).map((a) => a.id)).toEqual([flats.id]);
    await repo.updateAsset(main.id, { personalDefault: true });
    expect((await repo.listAssets()).filter((a) => a.personalDefault).map((a) => a.id)).toEqual([main.id]);
  });

  it("only accepts cash accounts, and keeps an account in use as cash", async () => {
    const fund = await repo.createAsset({ name: "Fondo", kind: "fondo", propertyId: null, assetTypeId: null, dailyUse: true, personalDefault: false, active: true });
    await expect(tx(fund.id)).rejects.toBeInstanceOf(ConstraintError);
    await expect(repo.setSectionAccount(flat.id, fund.id, false)).rejects.toBeInstanceOf(ConstraintError);
    await expect(repo.updateAsset(flats.id, { kind: "fondo" })).rejects.toBeInstanceOf(ConstraintError);
    await repo.updateAsset(main.id, { kind: "fondo" });
  });

  it("stores transfers, and deleting an account removes them and unlinks the rest", async () => {
    const t = await repo.createTransfer({ date: "2026-10-01", amount: 500, fromAccountId: main.id, toAccountId: flats.id, concept: "" });
    await expect(repo.updateTransfer(t.id, { toAccountId: main.id })).rejects.toBeInstanceOf(ConstraintError);
    await repo.updateTransfer(t.id, { amount: 600 });
    expect(await fresh().listTransfers()).toMatchObject([{ id: t.id, amount: 600 }]);
    const movement = await tx(flats.id);
    await repo.deleteAsset(flats.id);
    const other = fresh();
    expect(await other.listTransfers()).toEqual([]);
    expect((await other.getTransaction(movement.id))!.accountId).toBeNull();
    expect((await other.getProperty(flat.id))!.accountId).toBeNull();
  });
});

describe("accounts in files and older data", () => {
  it("round-trips a backup and merges with new ids", () => {
    const seed = createSeedData("2026-11-04");
    const r = parseBackup(JSON.stringify(createBackup(seed)));
    if (!r.ok) throw new Error(r.error);
    expect(r.data).toEqual(seed);
    const { data } = mergeSnapshot(seed, seed);
    const again = parseBackup(JSON.stringify(createBackup(data)));
    expect(again.ok ? "" : again.error).toBe("");
    expect(data.assets.filter((a) => a.personalDefault)).toHaveLength(1);
    const copy = data.properties.at(-1)!;
    expect(copy.accountId).not.toBe(seed.properties[0].accountId);
    expect(data.assets.find((a) => a.id === copy.accountId)!.name).toBe("Cuenta de los pisos");
  });

  it("replaces readable ids everywhere", () => {
    const d = { ...emptySnapshot(), assets: [main, flats].map((a, i) => ({ ...a, id: `c${i}` })), properties: [{ ...flat, id: "p", accountId: "c1" }],
      transfers: [{ id: "t", date: "2026-10-01", amount: 1, fromAccountId: "c0", toAccountId: "c1", concept: "" }] };
    const r = remapIds(d);
    expect(r.properties[0].accountId).toBe(r.assets[1].id);
    expect(r.transfers[0]).toMatchObject({ fromAccountId: r.assets[0].id, toAccountId: r.assets[1].id });
  });

  it("fills in data stored before accounts existed", () => {
    const old = structuredClone(createSeedData("2026-11-04")) as unknown as Record<string, Record<string, unknown>[] | undefined>;
    for (const k of ["properties", "transactions", "recurrings"]) for (const x of old[k]!) delete x.accountId;
    for (const a of old.assets!) delete a.personalDefault;
    delete old.transfers;
    const m = migrateSnapshot(old as unknown as Parameters<typeof migrateSnapshot>[0]);
    expect(m.transfers).toEqual([]);
    expect([...m.properties, ...m.transactions, ...m.recurrings].every((x) => x.accountId === null)).toBe(true);
    expect(m.assets.every((a) => a.personalDefault === false)).toBe(true);
  });

  it("rejects accounts that are not cash", () => {
    const seed = createSeedData("2026-11-04");
    seed.transactions[0].accountId = seed.assets.find((a) => a.kind === "fondo")!.id;
    const r = parseBackup(JSON.stringify(createBackup(seed)));
    expect(r.ok ? "" : r.error).toContain("no es un activo de tipo efectivo");
  });
});
