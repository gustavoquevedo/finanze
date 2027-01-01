"use client";

import Link from "next/link";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import { Amount } from "@/components/Amount";
import { getRepository } from "@/lib/data";
import { todayIso } from "@/lib/domain/dates";
import { mortgageStatus } from "@/lib/domain/mortgage";
import { nextOccurrence, planOf } from "@/lib/domain/recurring";
import { groupBySection, moveId } from "@/lib/domain/recurring-order";
import { describeSchedule, formatCents, formatShortDate } from "@/lib/format";
import { useData } from "@/lib/use-data";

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
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);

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
        const ids = g.items.map((x) => x.r.id);
        return (
          <section key={g.propertyId ?? "personal"} className="space-y-2">
            <h2 className="flex items-baseline justify-between px-1 font-semibold">
              {g.name}
              <span className="text-xs font-normal text-slate-500">
                {g.items.length === 1 ? "1 recurrente" : `${g.items.length} recurrentes`}
              </span>
            </h2>
            <ul className="divide-y divide-slate-100 rounded-xl bg-white shadow-sm">
              {g.items.map(({ r, next, status }, i) => (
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
            </ul>
          </section>
        );
      })}
    </div>
  );
}
