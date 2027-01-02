"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import Link from "next/link";
import { Amount } from "@/components/Amount";
import { Icon } from "@/lib/icons/Icon";
import { PendingBadge } from "@/components/PendingBadge";
import { Totals } from "@/components/Totals";
import { ExpectedBlock } from "@/components/ExpectedBlock";
import { getRepository, matchesFilter, type TransactionFilter } from "@/lib/data";
import { cashAccounts, recurringAccountId } from "@/lib/domain/accounts";
import { addMonths, dayInMonth, todayIso } from "@/lib/domain/dates";
import { expectedTransactions } from "@/lib/domain/recurring";
import { computeTotals } from "@/lib/domain/totals";
import { formatMonth, formatShortDate } from "@/lib/format";
import { PENDING, PERSONAL, transactionsHref } from "@/lib/transactions-url";
import { useData } from "@/lib/use-data";

/** Months ahead that can be chosen, to see what is expected. */
const MONTHS_AHEAD = 12;

export default function TransactionsPage() {
  // useSearchParams needs a Suspense boundary for static rendering.
  return (
    <Suspense>
      <TransactionsList />
    </Suspense>
  );
}

function TransactionsList() {
  const router = useRouter();
  const params = useSearchParams();
  const month = params.get("mes") ?? "";
  const property = params.get("piso") ?? "";
  const category = params.get("categoria") ?? "";
  const account = params.get("cuenta") ?? "";
  const onlyPending = params.get("estado") === PENDING;
  const year = month ? "" : /^\d{4}$/.test(params.get("anio") ?? "") ? params.get("anio")! : "";

  // Filters live in the URL so cards can link here and "back" keeps them.
  const setFilter = (key: "mes" | "anio" | "piso" | "categoria" | "cuenta" | "estado", value: string) => {
    const next = { mes: month, anio: year, piso: property, categoria: category, cuenta: account, estado: onlyPending ? PENDING : "", [key]: value };
    router.replace(transactionsHref(next), { scroll: false });
  };

  const thisMonth = todayIso().slice(0, 7);
  const isFuture = month > thisMonth;

  const [version, setVersion] = useState(0);
  const options = useData(async (repo) => {
    const [properties, categories, all, assets] = await Promise.all([
      repo.listProperties(),
      repo.listCategories(),
      repo.listTransactions(),
      repo.listAssets(),
    ]);
    return { properties, categories, accounts: cashAccounts(assets), months: [...new Set(all.map((t) => t.date.slice(0, 7)))] };
  });

  const filter: TransactionFilter = {
    month: month || undefined,
    from: year ? `${year}-01-01` : undefined,
    to: year ? `${year}-12-31` : undefined,
    categoryId: category || undefined,
    accountId: account || undefined,
    propertyId: property === PERSONAL ? null : property || undefined,
    confirmed: onlyPending ? false : undefined,
  };
  const list = useData((repo) => repo.listTransactions(filter), [month, year, property, category, account, version]);
  const pending = useData((repo) => repo.listTransactions({ ...filter, confirmed: false }), [month, year, property, category, account, version]);

  const months = [...new Set([thisMonth, ...(month ? [month] : []), ...(options.data?.months ?? [])])].sort().reverse();
  const ahead = [
    ...new Set([...Array.from({ length: MONTHS_AHEAD }, (_, i) => addMonths(thisMonth, i + 1)), ...months.filter((m) => m > thisMonth)]),
  ].sort();

  // What is still to come this month (or in the future month chosen), with the same filters. Apart from the real movements and their totals.
  const expected = useData(async (repo) => {
    const target = isFuture ? month : thisMonth;
    const [recurrings, sections, assets, real] = await Promise.all([
      repo.listRecurrings(),
      repo.listProperties(),
      repo.listAssets(),
      repo.listTransactions({ ...filter, confirmed: undefined, month: target }),
    ]);
    const entries = expectedTransactions(recurrings, todayIso(), dayInMonth(target, 31), (r) => recurringAccountId(r, sections, assets));
    return { entries: entries.filter((t) => matchesFilter(t, { ...filter, confirmed: undefined })), real, month: target };
  }, [month, year, property, category, account]);

  async function confirm(ids: string[]) {
    const repo = getRepository();
    for (const id of ids) await repo.updateTransaction(id, { confirmed: true });
    setVersion((v) => v + 1);
  }

  const categories = new Map(options.data?.categories.map((c) => [c.id, c]));
  const properties = new Map(options.data?.properties.map((p) => [p.id, p]));
  const selectClass = "w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm";

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Movimientos</h1>
      <Link
        href={`/movimientos/nuevo${params.toString() ? `?${params.toString()}` : ""}`}
        aria-label="Nuevo movimiento"
        className="fixed right-4 bottom-20 z-10 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-700 text-3xl text-white shadow-lg"
      >
        +
      </Link>

      <div className={`grid gap-2 ${options.data?.accounts.length ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
        <select aria-label="Mes" className={selectClass} value={month} onChange={(e) => setFilter("mes", e.target.value)}>
          <option value="">Mes</option>
          <optgroup label="Hasta hoy">
            {months.filter((m) => m <= thisMonth).map((m) => <option key={m} value={m}>{formatMonth(m)}</option>)}
          </optgroup>
          <optgroup label="Próximos meses (previstos)">
            {ahead.map((m) => <option key={m} value={m}>{formatMonth(m)}</option>)}
          </optgroup>
        </select>
        <select aria-label="Sección" className={selectClass} value={property} onChange={(e) => setFilter("piso", e.target.value)}>
          <option value="">Todo</option>
          <option value={PERSONAL}>Personal</option>
          {options.data?.properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select aria-label="Categoría" className={selectClass} value={category} onChange={(e) => setFilter("categoria", e.target.value)}>
          <option value="">Categorías</option>
          {options.data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {!!options.data?.accounts.length && (
          <select aria-label="Cuenta" className={selectClass} value={account} onChange={(e) => setFilter("cuenta", e.target.value)}>
            <option value="">Cuentas</option>
            {options.data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        )}
      </div>

      {year && (
        <button
          type="button"
          onClick={() => setFilter("anio", "")}
          className="rounded-full bg-slate-200 px-3 py-1 text-sm text-slate-700"
          aria-label={`Quitar filtro del año ${year}`}
        >
          Año {year} ✕
        </button>
      )}

      {(pending.data?.length ?? 0) > 0 || onlyPending ? (
        <button
          type="button"
          onClick={() => setFilter("estado", onlyPending ? "" : PENDING)}
          aria-pressed={onlyPending}
          className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm ${onlyPending ? "border-amber-500 bg-amber-100 text-amber-900" : "border-amber-300 bg-amber-50 text-amber-800"}`}
        >
          <span aria-hidden>⟳</span>
          <span className="flex-1">
            {pending.data?.length === 1 ? "1 automático pendiente" : `${pending.data?.length ?? 0} automáticos pendientes`} de confirmar
          </span>
          <span className="font-medium">{onlyPending ? "Ver todos" : "Ver"}</span>
        </button>
      ) : null}

      {expected.error && <p className="text-rose-700">Error: {expected.error}</p>}
      {list.error && <p className="text-rose-700">Error: {list.error}</p>}
      {list.data && (
        <>
          {/* A future month usually has nothing real yet: its totals are in the expected block. */}
          {(!isFuture || list.data.length > 0) && (
            <div className="rounded-xl bg-white p-4 shadow-sm"><Totals totals={computeTotals(list.data, categories)} /></div>
          )}
          {!onlyPending && expected.data && expected.data.entries.length > 0 && (
            <ExpectedBlock key={expected.data.month} {...expected.data} future={expected.data.month > thisMonth} categories={categories} properties={properties} />
          )}
          {list.data.length === 0 ? (
            <p className="text-center text-slate-500">
              {onlyPending ? "No hay movimientos pendientes de confirmar." : isFuture ? "Todavía no hay movimientos registrados en este mes." : "No hay movimientos."}
            </p>
          ) : (
            <>
              {onlyPending && (
                <button
                  type="button"
                  onClick={() => confirm(list.data!.map((t) => t.id))}
                  className="w-full rounded-lg bg-amber-500 px-4 py-3 font-medium text-white"
                >
                  {list.data.length === 1 ? "Confirmar" : `Confirmar los ${list.data.length}`}
                </button>
              )}
              <ul className="divide-y divide-slate-100 rounded-xl bg-white shadow-sm">
                {list.data.map((t) => (
                  <li key={t.id} className={`flex items-center ${t.confirmed ? "" : "bg-amber-50/60"}`}>
                    <Link
                      href={`/movimientos/editar?id=${encodeURIComponent(t.id)}`}
                      className="flex min-w-0 flex-1 items-center justify-between gap-3 py-3 pl-4 pr-2 active:bg-slate-50"
                    >
                      <Icon name={categories.get(t.categoryId)?.icon} className="h-5 w-5 text-slate-500" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{t.concept || categories.get(t.categoryId)?.name}</p>
                        <p className="truncate text-xs text-slate-500">
                          {!t.confirmed && <PendingBadge />}
                          {formatShortDate(t.date)} · {categories.get(t.categoryId)?.name} ·{" "}
                          {t.propertyId ? properties.get(t.propertyId)?.name : "Personal"}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm"><Amount cents={t.amount} type={t.type} /></span>
                    </Link>
                    {t.confirmed ? (
                      <span className="w-2 shrink-0" />
                    ) : (
                      <button
                        type="button"
                        onClick={() => confirm([t.id])}
                        aria-label={`Confirmar ${t.concept}`}
                        className="mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-amber-400 text-amber-700 active:bg-amber-100"
                      >
                        ✓
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}
