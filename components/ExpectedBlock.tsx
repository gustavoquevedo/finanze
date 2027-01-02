"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { ExpectedTransaction } from "@/lib/domain/recurring";
import { computeTotals } from "@/lib/domain/totals";
import type { Category, Property, Transaction } from "@/lib/domain/types";
import { dayInMonth } from "@/lib/domain/dates";
import { formatMonth, formatShortDate } from "@/lib/format";
import { Icon } from "@/lib/icons/Icon";
import { Amount } from "./Amount";
import { Totals } from "./Totals";

/** Kept while the app stays loaded, so coming back from a recurring finds it as it was. */
let remembered = false;

interface Props {
  entries: ExpectedTransaction[];
  /** `YYYY-MM`: the current month or a future one. */
  month: string;
  /** Future months start open: there is little else to see. */
  future: boolean;
  /** The month's real movements, for the total of the whole month. */
  real: Transaction[];
  categories: Map<string, Category>;
  properties: Map<string, Property>;
}

/** Movements the recurrings will still create in a month: collapsible, in blue, and not in the real totals. */
export function ExpectedBlock({ entries, month, future, real, categories, properties }: Props) {
  const [open, setOpen] = useState(future || remembered);
  function toggle() {
    if (!future) remembered = !open;
    setOpen(!open);
  }
  const sum = (type: Transaction["type"]) => entries.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);
  const income = sum("ingreso");
  const expense = sum("gasto");

  return (
    <section className="overflow-hidden rounded-xl border border-dashed border-sky-400 bg-sky-50">
      <h2>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="flex w-full items-center gap-2 px-3 py-3 text-left text-sm text-sky-900 active:bg-sky-100"
        >
          <ChevronRight aria-hidden className={`h-5 w-5 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />
          <span className="min-w-0 flex-1">
            <span className="block font-medium">
              {future ? `Previstos en ${formatMonth(month).toLowerCase()}` : `Previstos hasta el ${formatShortDate(dayInMonth(month, 31))}`} · {entries.length}
            </span>
            <span className="flex gap-3">
              {income > 0 && <Amount cents={income} type="ingreso" />}
              {expense > 0 && <Amount cents={expense} type="gasto" />}
            </span>
          </span>
        </button>
      </h2>
      {open && (
        <>
          <ul className="divide-y divide-sky-200 border-t border-sky-200">
            {entries.map((t) => (
              <li key={`${t.recurringId}|${t.date}|${t.categoryId}`}>
                <Link
                  href={`/recurrentes/editar?id=${encodeURIComponent(t.recurringId)}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 active:bg-sky-100"
                >
                  <Icon name={categories.get(t.categoryId)?.icon} className="h-5 w-5 text-sky-700" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{t.concept || categories.get(t.categoryId)?.name}</p>
                    <p className="truncate text-xs text-slate-600">
                      <span className="mr-1 rounded bg-sky-200 px-1 py-px text-[11px] font-medium text-sky-900">Previsto</span>
                      {formatShortDate(t.date)} · {categories.get(t.categoryId)?.name} ·{" "}
                      {t.propertyId ? properties.get(t.propertyId)?.name : "Personal"}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm"><Amount cents={t.amount} type={t.type} /></span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="space-y-2 border-t border-sky-200 px-4 py-3">
            <h3 className="text-sm font-medium text-sky-900">Total del mes con previstos</h3>
            <Totals totals={computeTotals([...real, ...entries], categories)} />
          </div>
        </>
      )}
    </section>
  );
}
