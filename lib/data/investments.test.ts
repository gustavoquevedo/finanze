import { beforeEach, describe, expect, it } from "vitest";
import { createLocalRepository } from "./local";
import { createMemoryStorage } from "./memory-storage";
import { ConstraintError, type Repository } from "./repository";
import { createSeedData } from "./seed";

let repo: Repository;

beforeEach(() => {
  repo = createLocalRepository({ storage: createMemoryStorage() });
});

const flat = () =>
  repo.createProperty({
    kind: "inmueble", name: "Piso", address: "", purchaseDate: "2020-01-01", acquisitionPrice: 10000000, purchaseCosts: 0,
    cadastralValue: null, constructionPercentage: 60, accountId: null, active: true,
  });

describe("assets and snapshots", () => {
  it("creates a real estate asset for each flat, once", async () => {
    const p = await flat();
    expect(await repo.syncPropertyAssets()).toBe(1);
    expect(await repo.syncPropertyAssets()).toBe(0);
    const [a] = await repo.listAssets();
    expect(a).toMatchObject({ kind: "inmobiliario", propertyId: p.id });
    await expect(repo.deleteAsset(a.id)).rejects.toBeInstanceOf(ConstraintError);
    await expect(repo.createAsset({ name: "X", kind: "inmobiliario", propertyId: null, assetTypeId: null, dailyUse: true, personalDefault: false, active: true })).rejects.toBeInstanceOf(ConstraintError);
  });

  it("removes the asset an older version created for a general section, keeping the section and the flats", async () => {
    const p = await flat();
    const office = await repo.createProperty({
      kind: "general", name: "Oficina", address: "", purchaseDate: "2020-01-01", acquisitionPrice: 0, purchaseCosts: 0,
      cadastralValue: null, constructionPercentage: 0, accountId: null, active: true,
    });
    await repo.syncPropertyAssets();
    const stray = await repo.createAsset({ name: "Oficina", kind: "inmobiliario", propertyId: office.id, assetTypeId: null, dailyUse: true, personalDefault: false, active: true });
    await repo.saveAssetSnapshot({ assetId: stray.id, date: "2026-01-01", value: 1, purchaseValue: null, fiscalCost: null });
    const pf = await repo.createPortfolio({ name: "Todo", parentId: null, assetIds: [stray.id] });

    expect(await repo.syncPropertyAssets()).toBe(0);
    expect((await repo.listAssets()).map((a) => a.propertyId)).toEqual([p.id]);
    expect(await repo.listAssetSnapshots()).toEqual([]);
    expect((await repo.listPortfolios()).find((x) => x.id === pf.id)!.assetIds).toEqual([]);
    expect(await repo.listProperties()).toHaveLength(2);
  });

  it("deleting a flat removes its asset, snapshots and memberships", async () => {
    const p = await flat();
    await repo.syncPropertyAssets();
    const [a] = await repo.listAssets();
    await repo.saveAssetSnapshot({ assetId: a.id, date: "2026-01-01", value: 1, purchaseValue: null, fiscalCost: null });
    const pf = await repo.createPortfolio({ name: "Todo", parentId: null, assetIds: [a.id] });
    await repo.deleteProperty(p.id);
    expect(await repo.listAssets()).toEqual([]);
    expect(await repo.listAssetSnapshots()).toEqual([]);
    expect((await repo.listPortfolios()).find((x) => x.id === pf.id)!.assetIds).toEqual([]);
  });

  it("keeps one snapshot per asset and date, sorted by date", async () => {
    const a = await repo.createAsset({ name: " Fondo ", kind: "fondo", propertyId: null, assetTypeId: null, dailyUse: true, personalDefault: false, active: true });
    expect(a.name).toBe("Fondo");
    await repo.saveAssetSnapshot({ assetId: a.id, date: "2026-02-01", value: 200, purchaseValue: null, fiscalCost: null });
    await repo.saveAssetSnapshot({ assetId: a.id, date: "2026-01-01", value: 100, purchaseValue: 90, fiscalCost: 80 });
    await repo.saveAssetSnapshot({ assetId: a.id, date: "2026-02-01", value: 250, purchaseValue: null, fiscalCost: null });
    expect((await repo.listAssetSnapshots(a.id)).map((s) => [s.date, s.value])).toEqual([["2026-01-01", 100], ["2026-02-01", 250]]);
    await expect(repo.saveAssetSnapshot({ assetId: a.id, date: "x", value: 1, purchaseValue: null, fiscalCost: null })).rejects.toBeInstanceOf(ConstraintError);
    await expect(repo.saveAssetSnapshot({ assetId: a.id, date: "2026-03-01", value: 1.5, purchaseValue: null, fiscalCost: null })).rejects.toBeInstanceOf(ConstraintError);
  });

  it("deleting an asset removes its snapshots and portfolio memberships", async () => {
    const a = await repo.createAsset({ name: "Fondo", kind: "fondo", propertyId: null, assetTypeId: null, dailyUse: true, personalDefault: false, active: true });
    await repo.saveAssetSnapshot({ assetId: a.id, date: "2026-01-01", value: 100, purchaseValue: null, fiscalCost: null });
    const pf = await repo.createPortfolio({ name: "Bogle", parentId: null, assetIds: [a.id, a.id] });
    expect(pf.assetIds).toEqual([a.id]);
    await repo.deleteAsset(a.id);
    expect(await repo.listAssetSnapshots()).toEqual([]);
    expect((await repo.listPortfolios())[0].assetIds).toEqual([]);
  });
});

describe("asset types", () => {
  it("creates unique types and untypes assets when one is deleted", async () => {
    const rv = await repo.createAssetType({ name: " Renta variable ", icon: null });
    expect(rv.name).toBe("Renta variable");
    await expect(repo.createAssetType({ name: "renta variable", icon: null })).rejects.toBeInstanceOf(ConstraintError);
    await expect(repo.createAssetType({ name: " ", icon: null })).rejects.toBeInstanceOf(ConstraintError);
    const a = await repo.createAsset({ name: "Fondo", kind: "fondo", propertyId: null, assetTypeId: rv.id, dailyUse: true, personalDefault: false, active: true });
    await expect(repo.createAsset({ name: "X", kind: "fondo", propertyId: null, assetTypeId: "nope", dailyUse: true, personalDefault: false, active: true })).rejects.toBeInstanceOf(ConstraintError);
    await expect(repo.updateAsset(a.id, { assetTypeId: "nope" })).rejects.toBeInstanceOf(ConstraintError);
    expect(await repo.updateAssetType(rv.id, { name: "RV" })).toMatchObject({ name: "RV" });
    await repo.deleteAssetType(rv.id);
    expect((await repo.listAssets())[0].assetTypeId).toBeNull();
    expect(await repo.listAssetTypes()).toEqual([]);
  });
});

describe("portfolios", () => {
  it("nests portfolios and rejects cycles", async () => {
    const root = await repo.createPortfolio({ name: "Raíz", parentId: null, assetIds: [] });
    const child = await repo.createPortfolio({ name: "Hija", parentId: root.id, assetIds: [] });
    const grandchild = await repo.createPortfolio({ name: "Nieta", parentId: child.id, assetIds: [] });
    await expect(repo.updatePortfolio(root.id, { parentId: grandchild.id })).rejects.toBeInstanceOf(ConstraintError);
    await expect(repo.updatePortfolio(root.id, { parentId: root.id })).rejects.toBeInstanceOf(ConstraintError);
    await expect(repo.createPortfolio({ name: "X", parentId: null, assetIds: ["nope"] })).rejects.toBeInstanceOf(ConstraintError);
  });

  it("deleting a portfolio moves its children up", async () => {
    const root = await repo.createPortfolio({ name: "Raíz", parentId: null, assetIds: [] });
    const child = await repo.createPortfolio({ name: "Hija", parentId: root.id, assetIds: [] });
    const grandchild = await repo.createPortfolio({ name: "Nieta", parentId: child.id, assetIds: [] });
    await repo.deletePortfolio(child.id);
    expect((await repo.listPortfolios()).find((p) => p.id === grandchild.id)!.parentId).toBe(root.id);
  });

  it("seed data is consistent", async () => {
    const seeded = createLocalRepository({ storage: createMemoryStorage(), initialData: () => createSeedData("2026-11-04") });
    expect(await seeded.syncPropertyAssets()).toBe(0);
    const assets = await seeded.listAssets();
    expect(assets.filter((a) => a.kind === "inmobiliario")).toHaveLength(2);
    const portfolios = await seeded.listPortfolios();
    const rv = assets.find((a) => a.name.startsWith("Fondo indexado RV"))!;
    expect(portfolios.filter((p) => p.assetIds.includes(rv.id)).map((p) => p.name).sort()).toEqual(["Bogle", "Renta variable"]);
  });
});
