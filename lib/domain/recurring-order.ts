import type { Id, IsoDate, Property, Recurring } from "./types";

export interface Ordered {
  r: Recurring;
  /** Next charge, or null if finished. */
  next: IsoDate | null;
}

export interface RecurringGroup<T extends Ordered> {
  /** `null` = «Personal». */
  propertyId: Id | null;
  name: string;
  items: T[];
}

/**
 * Recurrings grouped by section: sections by name, «Personal» last, empty ones left out. Inside,
 * the manual order; those never moved share position 0 and go by next date, finished ones last.
 */
export function groupBySection<T extends Ordered>(items: T[], sections: Property[]): RecurringGroup<T>[] {
  const named = [...sections].sort((a, b) => a.name.localeCompare(b.name, "es")).map((s) => ({ propertyId: s.id as Id | null, name: s.name }));
  return [...named, { propertyId: null, name: "Personal" }]
    .map((s) => ({
      ...s,
      items: items
        .filter((x) => x.r.propertyId === s.propertyId)
        .sort(
          (a, b) =>
            a.r.position - b.r.position ||
            (a.next ?? "9999").localeCompare(b.next ?? "9999") ||
            a.r.concept.localeCompare(b.r.concept, "es") ||
            a.r.id.localeCompare(b.r.id),
        ),
    }))
    .filter((g) => g.items.length > 0);
}

/** `ids` with the one at `index` moved one place up (-1) or down (+1); unchanged at the ends. */
export function moveId(ids: Id[], index: number, step: -1 | 1): Id[] {
  const to = index + step;
  if (to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}
