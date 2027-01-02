import { parseEuros } from "./money";
import type { Asset, AssetSnapshot, Cents, Id, IsoDate, Property, Recurring, Transaction, Transfer } from "./types";

/** Cash assets: the accounts sections, movements and transfers can use. */
export const cashAccounts = (assets: Asset[]) => assets.filter((a) => a.kind === "efectivo");

/** Default account of a section (`null` = Personal), or `null` if it has none. */
export function sectionAccountId(propertyId: Id | null, properties: Property[], assets: Asset[]): Id | null {
  if (propertyId === null) return assets.find((a) => a.kind === "efectivo" && a.personalDefault)?.id ?? null;
  return properties.find((p) => p.id === propertyId)?.accountId ?? null;
}

/** Account for a recurring's new movements: its own, or its section's. */
export const recurringAccountId = (r: Recurring, properties: Property[], assets: Asset[]): Id | null =>
  r.accountId ?? sectionAccountId(r.propertyId, properties, assets);

/**
 * Movements of a section that follow it to a new account: those without account or in the previous
 * one. Movements put in another account by hand are left alone.
 */
export const existingToRelink = (transactions: Transaction[], propertyId: Id | null, previous: Id | null, next: Id | null) =>
  transactions.filter(
    (t) => t.propertyId === propertyId && t.accountId !== next && (t.accountId === null || t.accountId === previous),
  );

/** A movement or transfer seen from one account. */
export type AccountEntry = { date: IsoDate; /** Positive = money in. */ delta: Cents } & (
  | { kind: "movimiento"; transaction: Transaction }
  | { kind: "transferencia"; transfer: Transfer }
);

export interface AccountsInput {
  transactions: Transaction[];
  transfers: Transfer[];
  snapshots: AssetSnapshot[];
}

/** What moved in an account with `after < date <= until`, newest first. Pending movements count. */
export function accountEntries(accountId: Id, input: Pick<AccountsInput, "transactions" | "transfers">, after: IsoDate, until: IsoDate): AccountEntry[] {
  const inRange = (d: IsoDate) => d > after && d <= until;
  const entries: AccountEntry[] = [];
  for (const t of input.transactions) {
    if (t.accountId !== accountId || !inRange(t.date)) continue;
    entries.push({ kind: "movimiento", date: t.date, delta: t.type === "ingreso" ? t.amount : -t.amount, transaction: t });
  }
  for (const t of input.transfers) {
    if (!inRange(t.date) || (t.fromAccountId !== accountId && t.toAccountId !== accountId)) continue;
    entries.push({ kind: "transferencia", date: t.date, delta: t.toAccountId === accountId ? t.amount : -t.amount, transfer: t });
  }
  return entries.sort((a, b) => b.date.localeCompare(a.date));
}

export interface BalanceEstimate {
  /** Balance it starts from: the last one recorded. It already includes that day's movements. */
  base: AssetSnapshot;
  entries: AccountEntry[];
  income: Cents;
  /** Money out, positive (mortgage principal and outgoing transfers included). */
  outgoings: Cents;
  /** base + income − outgoings. */
  estimate: Cents;
}

/**
 * Estimated balance of an account at the end of `date`. `ignoreSameDay` leaves out a balance recorded
 * on that very date, to compare it with what was expected. `null` without an earlier balance.
 */
export function estimateBalance(accountId: Id, input: AccountsInput, date: IsoDate, ignoreSameDay = false): BalanceEstimate | null {
  let base: AssetSnapshot | null = null;
  for (const s of input.snapshots) {
    if (s.assetId !== accountId || s.date > date || (ignoreSameDay && s.date === date)) continue;
    if (!base || s.date > base.date) base = s;
  }
  if (!base) return null;
  const entries = accountEntries(accountId, input, base.date, date);
  const income = entries.reduce((s, e) => s + Math.max(0, e.delta), 0);
  const outgoings = entries.reduce((s, e) => s + Math.max(0, -e.delta), 0);
  return { base, entries, income, outgoings, estimate: base.value + income - outgoings };
}

export interface TransferFormValues {
  date: string;
  amount: string;
  fromAccountId: string;
  toAccountId: string;
  concept: string;
}
export type TransferFormErrors = Partial<Record<keyof TransferFormValues, string>>;

/** Validates the transfer form. Messages are in Spanish (UI). */
export function validateTransferForm(
  v: TransferFormValues,
): { ok: true; value: Omit<Transfer, "id"> } | { ok: false; errors: TransferFormErrors } {
  const errors: TransferFormErrors = {};
  const amount = parseEuros(v.amount);
  if (amount === null) errors.amount = "Importe no válido. Ejemplo: 950,50";
  else if (amount <= 0) errors.amount = "El importe debe ser mayor que 0.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date)) errors.date = "Indica una fecha.";
  if (!v.fromAccountId) errors.fromAccountId = "Elige la cuenta de origen.";
  if (!v.toAccountId) errors.toAccountId = "Elige la cuenta de destino.";
  else if (v.toAccountId === v.fromAccountId) errors.toAccountId = "Elige una cuenta distinta de la de origen.";
  if (amount === null || Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { date: v.date, amount, fromAccountId: v.fromAccountId, toAccountId: v.toAccountId, concept: v.concept.trim() } };
}

/** Whether anything uses this cash account: a section, Personal, a recurring, a movement or a transfer. */
export function isLinked(
  account: Asset,
  d: Pick<AccountsInput, "transactions" | "transfers"> & { properties: Property[]; recurrings: Recurring[] },
): boolean {
  return (
    account.personalDefault ||
    [...d.properties, ...d.recurrings, ...d.transactions].some((x) => x.accountId === account.id) ||
    d.transfers.some((t) => t.fromAccountId === account.id || t.toAccountId === account.id)
  );
}
