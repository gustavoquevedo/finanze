import type { Snapshot } from "@/lib/domain/types";

/** UUID v4. Falls back to Math.random where `crypto.randomUUID` is unavailable (e.g. plain http on a LAN). */
export function newId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * UUID derived from `key`: the same key always gives the same id. Automatic transactions use it, so
 * two devices generating the same occurrence write the same row instead of two.
 */
export function stableId(key: string): string {
  // cyrb128: a small synchronous 128-bit hash (crypto.subtle is async and needs https).
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < key.length; i++) {
    const k = key.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  const hex = [h1 ^ h2 ^ h3 ^ h4, h2 ^ h1, h3 ^ h1, h4 ^ h1].map((h) => (h >>> 0).toString(16).padStart(8, "0")).join("");
  // Version 8 (custom) and the standard variant bits.
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20)}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (id: string) => UUID.test(id);

/**
 * Replaces ids that are not UUIDs (e.g. "piso-centro" from a hand-made import file) with new
 * UUIDs, updating every reference. Ids are unique per collection, so each collection has its
 * own map. Returns a new object; UUIDs are kept.
 */
export function remapIds(data: Snapshot): Snapshot {
  const maps = new Map<string, Map<string, string>>();
  const mapFor = (collection: string) => {
    if (!maps.has(collection)) maps.set(collection, new Map());
    return maps.get(collection)!;
  };
  const own = (collection: string, id: string) => {
    if (isUuid(id)) return id;
    const m = mapFor(collection);
    if (!m.has(id)) m.set(id, newId());
    return m.get(id)!;
  };
  // References are resolved after every own id has been mapped.
  const ref = (collection: string, id: string) => (isUuid(id) ? id : (maps.get(collection)?.get(id) ?? id));
  const refOrNull = (collection: string, id: string | null) => (id === null ? null : ref(collection, id));

  const ids = {
    properties: data.properties.map((x) => own("properties", x.id)),
    categories: data.categories.map((x) => own("categories", x.id)),
    recurrings: data.recurrings.map((x) => own("recurrings", x.id)),
    transactions: data.transactions.map((x) => own("transactions", x.id)),
    assetTypes: data.assetTypes.map((x) => own("assetTypes", x.id)),
    assets: data.assets.map((x) => own("assets", x.id)),
    assetSnapshots: data.assetSnapshots.map((x) => own("assetSnapshots", x.id)),
    portfolios: data.portfolios.map((x) => own("portfolios", x.id)),
    transfers: data.transfers.map((x) => own("transfers", x.id)),
  };
  return {
    properties: data.properties.map((p, i) => ({ ...p, id: ids.properties[i], accountId: refOrNull("assets", p.accountId) })),
    categories: data.categories.map((c, i) => ({ ...c, id: ids.categories[i] })),
    recurrings: data.recurrings.map((r, i) => ({
      ...r,
      id: ids.recurrings[i],
      categoryId: ref("categories", r.categoryId),
      propertyId: refOrNull("properties", r.propertyId),
      accountId: refOrNull("assets", r.accountId),
      mortgage: r.mortgage ? { ...r.mortgage, principalCategoryId: ref("categories", r.mortgage.principalCategoryId) } : null,
    })),
    transactions: data.transactions.map((t, i) => ({
      ...t,
      id: ids.transactions[i],
      categoryId: ref("categories", t.categoryId),
      propertyId: refOrNull("properties", t.propertyId),
      accountId: refOrNull("assets", t.accountId),
      recurringId: refOrNull("recurrings", t.recurringId),
    })),
    assetTypes: data.assetTypes.map((t, i) => ({ ...t, id: ids.assetTypes[i] })),
    assets: data.assets.map((a, i) => ({
      ...a,
      id: ids.assets[i],
      propertyId: refOrNull("properties", a.propertyId),
      assetTypeId: refOrNull("assetTypes", a.assetTypeId),
    })),
    assetSnapshots: data.assetSnapshots.map((s, i) => ({ ...s, id: ids.assetSnapshots[i], assetId: ref("assets", s.assetId) })),
    portfolios: data.portfolios.map((p, i) => ({
      ...p,
      id: ids.portfolios[i],
      parentId: refOrNull("portfolios", p.parentId),
      assetIds: p.assetIds.map((a) => ref("assets", a)),
    })),
    transfers: data.transfers.map((t, i) => ({
      ...t,
      id: ids.transfers[i],
      fromAccountId: ref("assets", t.fromAccountId),
      toAccountId: ref("assets", t.toAccountId),
    })),
  };
}
