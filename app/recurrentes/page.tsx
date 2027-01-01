"use client";

import Link from "next/link";
import { ChevronDown, ChevronRight, ChevronUp } from "lucide-react";
import { useState } from "react";
import { Amount } from "@/components/Amount";
import { getRepository } from "@/lib/data";
import { dayInMonth, todayIso } from "@/lib/domain/dates";
import { mortgageStatus } from "@/lib/domain/mortgage";
import { nextOccurrence, planOf, scheduledTotals, type RecurringTotals } from "@/lib/domain/recurring";
import type { Recurring } from "@/lib/domain/types";
import { groupBySection, moveId } from "@/lib/domain/recurring-order";
import { describeSchedule, formatCents, formatShortDate } from "@/lib/format";
import { useData } from "@/lib/use-data";

/**
 * Open sections: none at first. Kept while the app stays loaded, so coming back from editing a
 * recurring finds its section as it was.
 */
let remembered: ReadonlySet<string> = new Set();

export default function RecurringsPage() {
  const { data, error, reload } = useData(async (repo) => {
    const [recurrings, properties] = await Promise.all([repo.listRecurrings(), repo.listProperties()]);
    const today = todayIso();
    return groupBySection(
      recurrings.map((r) => {
        const after = r.generatedUntil && r.generatedUntil > today ? r.generatedUntil : today;
        const status = r.mortgage ? mortgageStatus(planOf(r), r.mortgage.principal, today, r.mortgage.adjustments) : null;
        return {
          r,
          status,
          next: status ? (status.next?.date ?? null) : nextOccurrence(r, after),
        };
      }),
      properties,
    );
  });
  const [openSections, setOpenSections] = useState(remembered);
  function toggle(key: string) {
    const next = new Set(openSections);
    if (!next.delete(key)) next.add(key);
    remembered = next;
    setOpenSections(next);
  }
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);

  const today = todayIso();
  const month = today.slice(0, 7);
  const year = today.slice(0, 4);
  const totalsOf = (rules: Recurring[]) => ({
    month: scheduledTotals(rules, `${month}-01`, dayInMonth(month, 31)),
    year: scheduledTotals(rules, `${year}-01-01`, `${year}-12-31`),
  });

  async function move(ids: string[], index: number, step: -1 | 1) {
    setMoving(true);
    setMoveError(null);
    try {
      await getRepository().reorderRecurrings(moveId(ids, index, step));
      reload();
    } catch (e) {
      setMoveError(e instanceof Error ? e.message : String(e));
    } finally {
      setMoving(false);
    }
  }

  return (
    <div className="space-y-4 pb-16">
      <h1 className="text-2xl font-bold">Recurrentes</h1>
      <p className="text-sm text-slate-600">
        Se añaden solos el día previsto como movimientos <span className="font-medium text-amber-800">⟳ automáticos</span>, que
        cuentan en los totales hasta que los confirmes.
      </p>
      <Link
        href="/recurrentes/nuevo"
        aria-label="Nuevo recurrente"
        className="fixed right-4 bottom-20 z-10 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-700 text-3xl text-white shadow-lg"
      >
        +
      </Link>
      {error && <p className="text-rose-700">Error: {error}</p>}
      {data?.length === 0 && <p className="text-center text-slate-500">No hay recurrentes. Pulsa + para crear uno.</p>}
      {moveError && (
        <p role="alert" className="text-rose-700">
          No se pudo cambiar el orden: {moveError}
        </p>
      )}
      {data?.map((g) => {
        const key = g.propertyId ?? "personal";
        const open = openSections.has(key);
        const ids = g.items.map((x) => x.r.id);
        const totals = totalsOf(g.items.map((x) => x.r));
        return (
          <section key={key} className="space-y-2">
            <h2>
              <button
                type="button"
                onClick={() => toggle(key)}
                aria-expanded={open}
                className="flex w-full items-center gap-2 rounded px-1 py-1 text-left font-semibold"
              >
                <ChevronRight aria-hidden className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${open ? "rotate-90" : ""}`} />
                <span className="min-w-0 flex-1 truncate">{g.name}</span>
                <span className="text-xs font-normal text-slate-500">
                  {g.items.length === 1 ? "1 recurrente" : `${g.items.length} recurrentes`}
                </span>
              </button>
            </h2>
            <ul className="divide-y divide-slate-100 rounded-xl bg-white shadow-sm">
              {(open ? g.items : []).map(({ r, next, status }, i) => (
                <li key={r.id} className="flex items-center">
                  <Link
                    href={`/recurrentes/editar?id=${encodeURIComponent(r.id)}`}
                    className={`flex min-w-0 flex-1 items-center justify-between gap-3 py-3 pl-4 ${g.items.length > 1 ? "pr-1" : "pr-4"} active:bg-slate-50 ${next ? "" : "opacity-60"}`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{r.concept}</p>
                      <p className="truncate text-xs text-slate-500">
                        {status ? (
                          <>
                            🏦 Hipoteca ·{" "}
                            {status.last ? `${status.last.number}/${r.mortgage!.installments}` : `0/${r.mortgage!.installments}`}{" "}
                            · pendiente {formatCents(status.balance)}
                          </>
                        ) : (
                          describeSchedule(r)
                        )}
                      </p>
                      <p className="text-xs text-slate-500">
                        {next ? `Próximo: ${formatShortDate(next)} ${next.slice(0, 4)}` : "Finalizado"}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm">
                      <Amount cents={status?.next?.payment ?? r.amount} type={r.type} />
                    </span>
                  </Link>
                  {g.items.length > 1 && (
                    <div className="flex shrink-0 flex-col pr-1">
                      {([-1, 1] as const).map((step) => (
                        <button
                          key={step}
                          type="button"
                          onClick={() => !moving && void move(ids, i, step)}
                          disabled={step === -1 ? i === 0 : i === ids.length - 1}
                          aria-label={`${step === -1 ? "Subir" : "Bajar"} ${r.concept}`}
                          className="flex h-9 w-10 items-center justify-center rounded text-slate-500 active:bg-slate-100 disabled:opacity-25"
                        >
                          {step === -1 ? (
                            <ChevronUp aria-hidden className="h-5 w-5" />
                          ) : (
                            <ChevronDown aria-hidden className="h-5 w-5" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              ))}
              <li className="flex items-center justify-between gap-3 bg-slate-50 first:rounded-t-xl last:rounded-b-xl px-4 py-3 text-sm">
                <span className="font-semibold">Total</span>
                <span className="flex gap-5 text-right">
                  <NetTotal label="Este mes" cents={totals.month.net} />
                  <NetTotal label="Este año" cents={totals.year.net} />
                </span>
              </li>
            </ul>
          </section>
        );
      })}
      {data && data.length > 0 && <GeneralTotal {...totalsOf(data.flatMap((g) => g.items.map((x) => x.r)))} />}
    </div>
  );
}

function NetTotal({ label, cents }: { label: string; cents: number }) {
  return (
    <span>
      <span className="block text-xs text-slate-500">{label}</span>
      <span className="font-semibold">
        <Amount cents={cents} />
      </span>
    </span>
  );
}

/** Income, expenses and net of every section, for this month and this year. */
function GeneralTotal({ month, year }: { month: RecurringTotals; year: RecurringTotals }) {
  const row = (label: string, a: React.ReactNode, b: React.ReactNode, strong = false) => (
    <tr className={strong ? "border-t border-slate-200 font-semibold" : ""}>
      <th scope="row" className={`py-1.5 text-left ${strong ? "" : "font-normal text-slate-600"}`}>
        {label}
      </th>
      <td className="py-1.5 pl-3 text-right whitespace-nowrap">{a}</td>
      <td className="py-1.5 pl-3 text-right whitespace-nowrap">{b}</td>
    </tr>
  );
  return (
    <section className="space-y-2 rounded-xl bg-white p-4 shadow-sm">
      <h2 className="font-semibold">Total general</h2>
      <table className="w-full text-sm">
        <thead className="text-xs text-slate-500">
          <tr>
            <td />
            <th scope="col" className="text-right font-normal">Este mes</th>
            <th scope="col" className="text-right font-normal">Este año</th>
          </tr>
        </thead>
        <tbody>
          {row("Ingresos", <Amount cents={month.income} type="ingreso" />, <Amount cents={year.income} type="ingreso" />)}
          {row("Gastos", <Amount cents={month.expense} type="gasto" />, <Amount cents={year.expense} type="gasto" />)}
          {row("Total", <Amount cents={month.net} />, <Amount cents={year.net} />, true)}
        </tbody>
      </table>
      <p className="text-xs text-slate-500">
        Todo lo previsto en el mes y el año completos, cobrado o no. Las hipotecas cuentan la cuota entera.
      </p>
    </section>
  );
}
