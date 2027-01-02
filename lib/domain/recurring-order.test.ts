import { describe, expect, it } from "vitest";
import { createLocalRepository } from "@/lib/data/local";
import { createMemoryStorage } from "@/lib/data/memory-storage";
import { createSeedData } from "@/lib/data/seed";
import { validatePropertyForm } from "./property-form";
import { groupBySection, moveId } from "./recurring-order";
import { categoriesFor } from "./transaction-form";

const repo = () => createLocalRepository({ storage: createMemoryStorage(), initialData: () => createSeedData("2026-11-04") });

describe("sections and manual order", () => {
  it("groups by section, Personal last, and keeps a moved order inside each", async () => {
    const r = repo();
    const groups = async () => groupBySection((await r.listRecurrings()).map((x) => ({ r: x, next: x.startDate })), await r.listProperties());
    const before = await groups();
    expect(before.map((g) => g.name)).toEqual(["Apartamento Playa", "Piso Centro", "Personal"]);
    const ids = before[1].items.map((x) => x.r.id);
    const moved = moveId(ids, 2, -1);
    expect(moved.slice(0, 3)).toEqual([ids[0], ids[2], ids[1]]);
    await r.reorderRecurrings(moved);
    const after = await groups();
    expect(after[1].items.map((x) => x.r.id)).toEqual(moved);
    expect(after[0].items.map((x) => x.r.id)).toEqual(before[0].items.map((x) => x.r.id));
    expect(moveId(ids, 0, -1)).toBe(ids);
    expect(moveId(ids, ids.length - 1, 1)).toBe(ids);
  });

  it("puts new recurrings, and those changing section, at the end", async () => {
    const r = repo();
    const [playa, centro] = await r.listProperties();
    const ofCentro = (await r.listRecurrings()).filter((x) => x.propertyId === centro.id);
    await r.reorderRecurrings(ofCentro.map((x) => x.id));
    expect((await r.createRecurring({ ...ofCentro[0], concept: "Nuevo" })).position).toBe(ofCentro.length);
    const other = (await r.listRecurrings()).find((x) => x.propertyId === playa.id)!;
    expect((await r.updateRecurring(other.id, { propertyId: centro.id })).position).toBe(ofCentro.length + 1);
  });

  it("general sections need only a name, take any category and get no asset", async () => {
    const r = repo();
    const form = validatePropertyForm({
      kind: "general", name: " Oficina ", address: "", purchaseDate: "", acquisitionPrice: "", purchaseCosts: "",
      cadastralValue: "", constructionPercentage: "", accountId: "", active: true,
    });
    if (!form.ok) throw new Error("invalid");
    const office = await r.createProperty(form.value);
    expect(office).toMatchObject({ kind: "general", name: "Oficina" });
    expect(await r.syncPropertyAssets()).toBe(0);
    const categories = await r.listCategories();
    const sections = await r.listProperties();
    expect(categoriesFor(categories, office.id, sections)).toHaveLength(categories.length);
    expect(categoriesFor(categories, sections.find((s) => s.kind === "inmueble")!.id, sections).every((c) => c.scope === "piso")).toBe(true);
  });
});
